import type { StatusSourceConfig } from './types.ts';

export const USER_AGENT =
  'Skiable/1.0 (personal ski map; status checked at most every 10 min; +https://github.com/nikolabebic95/skiable)';

export interface FetchResult {
  url: string;
  status: number;
  contentType: string;
  body: string;
  /** When the (first) request was sent. */
  fetchedAt: string;
}

const siteTails = new Map<string, Promise<unknown>>();

/** Runs fn once every earlier request to the same website is done, so no website ever gets two at the same time. */
export function whenSiteIsFree<T>(url: string, fn: () => Promise<T>): Promise<T> {
  const site = new URL(url).host.replace(/^www\./, '');
  const run = (siteTails.get(site) ?? Promise.resolve()).then(fn);
  siteTails.set(site, run.catch(() => {}));
  return run;
}

/** Shared by the requests of one status run. */
export interface RequestBudget {
  /** Runs fn when fewer than the allowed number of requests are in flight. */
  slot<T>(fn: () => Promise<T>): Promise<T>;
  /** Throws once the run's time for fetching is up. */
  checkTime(): void;
}

export function requestBudget(maxAtOnce: number, maxMs: number): RequestBudget {
  if (!Number.isInteger(maxAtOnce) || maxAtOnce < 1) throw new Error(`The number of requests at once must be 1 or more, not ${maxAtOnce}`);
  const deadline = Date.now() + maxMs;
  const waiting: (() => void)[] = [];
  let free = maxAtOnce;
  return {
    async slot(fn) {
      if (free > 0) free--;
      else await new Promise<void>((r) => waiting.push(r));
      try {
        return await fn();
      } finally {
        // A finished request hands its slot straight to the next one waiting.
        const next = waiting.shift();
        if (next) next();
        else free++;
      }
    },
    checkTime() {
      if (Date.now() >= deadline) throw new Error(`not fetched: the run's ${Math.round(maxMs / 60_000)} min for fetching were up`);
    },
  };
}

const nextSlotByHost = new Map<string, number>();

/** Waits for this host's next free slot; slots are reserved synchronously, so concurrent callers queue up too. */
async function honourCrawlDelay(url: string, delaySeconds?: number): Promise<void> {
  if (!delaySeconds) return;
  const host = new URL(url).host;
  const now = Date.now();
  const at = Math.max(now, nextSlotByHost.get(host) ?? 0);
  nextSlotByHost.set(host, at + delaySeconds * 1000);
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

/** One polite request: descriptive UA, timeout, no retries, one at a time per website, the host's crawl delay if
 *  declared. It takes one of the budget's slots only once its website is free, so waiting never holds up other sites. */
export async function politeFetch(
  src: Pick<StatusSourceConfig, 'url' | 'method' | 'headers' | 'body' | 'crawl_delay_seconds'>,
  timeoutMs = 30_000,
  budget?: RequestBudget,
): Promise<FetchResult> {
  return whenSiteIsFree(src.url, async () => {
    budget?.checkTime();
    await honourCrawlDelay(src.url, src.crawl_delay_seconds);
    if (!budget) return request(src, timeoutMs);
    return budget.slot(async () => {
      budget.checkTime();
      return request(src, timeoutMs);
    });
  });
}

async function request(
  src: Pick<StatusSourceConfig, 'url' | 'method' | 'headers' | 'body'>,
  timeoutMs: number,
): Promise<FetchResult> {
  const fetchedAt = new Date().toISOString();
  const res = await fetch(src.url, {
    method: src.method ?? 'GET',
    headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en,de;q=0.8', ...src.headers },
    body: src.body,
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'follow',
  });
  const body = await res.text();
  return {
    url: src.url,
    status: res.status,
    contentType: res.headers.get('content-type') ?? '',
    body,
    fetchedAt,
  };
}

export const PAGE_SEPARATOR = '\n<!-- skiable:page -->\n';

/** Fetches a source; a paginated one page by page, one at a time with a pause, joined with PAGE_SEPARATOR.
 *  Stops at the first page without the "more" marker, an error status, or max_pages. */
export async function fetchSource(src: StatusSourceConfig, pauseMs = 1000, budget?: RequestBudget): Promise<FetchResult> {
  const p = src.paginate;
  if (!p) return politeFetch(src, undefined, budget);
  const bodies: string[] = [];
  let last: FetchResult | undefined;
  let fetchedAt: string | undefined;
  for (let page = p.from; page < p.from + p.max_pages; page++) {
    if (last) await new Promise((r) => setTimeout(r, pauseMs));
    const fill = (s?: string) => s?.replaceAll('{page}', String(page));
    last = await politeFetch({ ...src, url: fill(src.url)!, body: fill(src.body) }, undefined, budget);
    fetchedAt ??= last.fetchedAt;
    if (last.status >= 400) return last;
    bodies.push(last.body);
    if (!last.body.includes(p.more_marker)) return { ...last, fetchedAt, url: src.url, body: bodies.join(PAGE_SEPARATOR) };
  }
  throw new Error(`${src.name}: still more pages after ${p.max_pages}; raise paginate.max_pages`);
}

export function extensionFor(contentType: string, body: string): string {
  if (contentType.includes('json') || /^\s*[[{]/.test(body)) return 'json';
  if (contentType.includes('xml') && !contentType.includes('html')) return 'xml';
  return 'html';
}
