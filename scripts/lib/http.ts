import { load } from 'cheerio';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import type { StatusSourceConfig } from './types.ts';

// Node drops a connection attempt after 250 ms to try the site's next address. GitHub's runners have no IPv6, so for a
// site with one IPv4 and one IPv6 address a single slow connect was a "fetch failed".
setDefaultAutoSelectFamilyAttemptTimeout(5_000);

export const USER_AGENT =
  'Skiable/1.0 (personal ski map; status checked at most every 10 min; +https://github.com/nikolabebic95/skiable)';

export interface FetchResult {
  url: string;
  status: number;
  contentType: string;
  body: string;
  /** When the (first) request was sent. */
  fetchedAt: string;
  /** The response's Last-Modified header, as sent. */
  lastModified?: string;
  /** How long the website asked us to wait (Retry-After). */
  retryAfterMs?: number;
}

const siteOf = (url: string) => new URL(url).host.replace(/^www\./, '');

const siteTails = new Map<string, Promise<unknown>>();

/** Runs fn once every earlier request to the same website is done, so no website ever gets two at the same time. */
export function whenSiteIsFree<T>(url: string, fn: () => Promise<T>): Promise<T> {
  const site = siteOf(url);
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
  timeLeft(): number;
  /** How long to wait before each further try of a request that failed briefly. */
  retryPausesMs: number[];
  /** Websites that used up their tries: their other requests get one try each, until one works. */
  down: Set<string>;
  /** Until when a website asked not to be sent anything. */
  blockedUntil: Map<string, number>;
}

const RETRY_PAUSES_MS = [2_000, 5_000];
/** A longer Retry-After is left for the next run. */
const MAX_RETRY_AFTER_MS = 30_000;

export function requestBudget(maxAtOnce: number, maxMs: number, retryPausesMs = RETRY_PAUSES_MS): RequestBudget {
  if (!Number.isInteger(maxAtOnce) || maxAtOnce < 1) throw new Error(`The number of requests at once must be 1 or more, not ${maxAtOnce}`);
  const deadline = Date.now() + maxMs;
  const waiting: (() => void)[] = [];
  let free = maxAtOnce;
  return {
    retryPausesMs,
    down: new Set(),
    blockedUntil: new Map(),
    timeLeft: () => deadline - Date.now(),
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

const nextSlotBySite = new Map<string, number>();

/** Waits for this website's next free slot; slots are reserved synchronously, so concurrent callers queue up too. */
async function honourCrawlDelay(url: string, delaySeconds?: number): Promise<void> {
  if (!delaySeconds) return;
  const site = siteOf(url);
  const now = Date.now();
  const at = Math.max(now, nextSlotBySite.get(site) ?? 0);
  nextSlotBySite.set(site, at + delaySeconds * 1000);
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

/** What went wrong, with the reasons fetch() hides in `cause` ("fetch failed: connect ETIMEDOUT 192.0.2.1:443"). */
export function describeError(e: unknown): string {
  const { message, code, cause, errors } = e as { message?: string; code?: string; cause?: unknown; errors?: unknown[] };
  const reasons = [...(errors ?? []), ...(cause ? [cause] : [])].map(describeError);
  return [message || (reasons.length ? '' : (code ?? String(e))), reasons.join('; ')].filter(Boolean).join(': ');
}

/** How long to wait before trying again, or undefined to give up. Only failures that tend to pass are tried again: network
 *  errors (not our own timeout, which already waited long), 5xx, and a 429 that says how long to wait. */
function retryWait(result: FetchResult | undefined, error: unknown, pause: number | undefined): number | undefined {
  if (pause === undefined) return undefined;
  if (!result) return error instanceof TypeError ? pause : undefined; // fetch() reports every network error as a TypeError
  const { status, retryAfterMs } = result;
  if (status < 500 && !(status === 429 && retryAfterMs !== undefined)) return undefined;
  return (retryAfterMs ?? 0) <= MAX_RETRY_AFTER_MS ? Math.max(pause, retryAfterMs ?? 0) : undefined;
}

/** One polite request: descriptive UA, timeout, a few tries, one at a time per website, the host's crawl delay if
 *  declared. It takes one of the budget's slots only once its website is free, so waiting never holds up other sites. */
export async function politeFetch(
  src: Pick<StatusSourceConfig, 'url' | 'method' | 'headers' | 'body' | 'crawl_delay_seconds' | 'stop_at'>,
  timeoutMs = 30_000,
  budget = requestBudget(1, Infinity),
): Promise<FetchResult> {
  const site = siteOf(src.url);
  return whenSiteIsFree(src.url, async () => {
    const pauses = budget.down.has(site) ? [] : budget.retryPausesMs;
    for (let tries = 1; ; tries++) {
      budget.checkTime();
      const blockedUntil = budget.blockedUntil.get(site) ?? 0;
      if (Date.now() < blockedUntil) throw new Error(`not fetched: ${site} asked to wait until ${new Date(blockedUntil).toISOString()}`);
      await honourCrawlDelay(src.url, src.crawl_delay_seconds);
      let result: FetchResult | undefined;
      let error: unknown;
      try {
        result = await budget.slot(async () => {
          budget.checkTime();
          return request(src, timeoutMs);
        });
      } catch (e) {
        error = e;
      }
      if (result && result.status < 400) {
        budget.down.delete(site);
        return result;
      }
      const wait = retryWait(result, error, pauses[tries - 1]);
      if (wait !== undefined && wait < budget.timeLeft()) {
        console.warn(`${site}: ${result ? `HTTP ${result.status}` : describeError(error)}; trying again in ${wait / 1000} s`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      if (tries > pauses.length) budget.down.add(site);
      if (result?.retryAfterMs) budget.blockedUntil.set(site, Date.now() + result.retryAfterMs);
      if (result) return result;
      throw new Error(describeError(error) + (tries > 1 ? ` (tried ${tries} times)` : ''), { cause: error });
    }
  });
}

/** Retry-After is a number of seconds or a date. */
function retryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const ms = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isNaN(ms) ? undefined : Math.max(0, ms);
}

/** The response up to the marker; the rest isn't downloaded. */
async function readUntil(res: Response, marker: string): Promise<string> {
  if (!res.body) return '';
  const decoder = new TextDecoder();
  let text = '';
  // Leaving the loop early cancels the download.
  for await (const chunk of res.body) {
    const from = Math.max(0, text.length - marker.length);
    text += decoder.decode(chunk, { stream: true });
    const end = text.indexOf(marker, from);
    if (end >= 0) return text.slice(0, end);
  }
  return text + decoder.decode();
}

async function request(
  src: Pick<StatusSourceConfig, 'url' | 'method' | 'headers' | 'body' | 'stop_at'>,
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
  const body = src.stop_at && res.ok ? await readUntil(res, src.stop_at) : await res.text();
  return {
    url: src.url,
    status: res.status,
    contentType: res.headers.get('content-type') ?? '',
    body,
    fetchedAt,
    lastModified: res.headers.get('last-modified') ?? undefined,
    retryAfterMs: retryAfterMs(res.headers.get('retry-after')),
  };
}

/** The first link on the page whose address starts with `prefix`. */
function linkOn(page: FetchResult, prefix: string): string | undefined {
  const $ = load(page.body);
  return $('a[href]')
    .toArray()
    .map((a) => $(a).attr('href')!)
    .filter((href) => URL.canParse(href, page.url))
    .map((href) => new URL(href, page.url).href)
    .find((href) => href.startsWith(prefix));
}

export const PAGE_SEPARATOR = '\n<!-- skiable:page -->\n';

/** Fetches a source; one with follow_link by way of the page that links to it, and a paginated one page by page, one at a time with a pause, joined with PAGE_SEPARATOR.
 *  Stops at the first page without the "more" marker, an error status, or max_pages. */
export async function fetchSource(src: StatusSourceConfig, pauseMs = 1000, budget?: RequestBudget): Promise<FetchResult> {
  const p = src.paginate;
  if (src.follow_link) {
    const page = await politeFetch(src, undefined, budget);
    if (page.status >= 400) return page;
    const url = linkOn(page, src.follow_link);
    if (!url) throw new Error(`${src.name}: no link to ${src.follow_link} on ${src.url}`);
    await new Promise((r) => setTimeout(r, pauseMs));
    return politeFetch({ ...src, url }, undefined, budget);
  }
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
