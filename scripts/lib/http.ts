import type { StatusSourceConfig } from './types.ts';

export const USER_AGENT =
  'Skiable/1.0 (personal ski map; status checked at most every 10 min; +https://github.com/nikolabebic95/skiable)';

export interface FetchResult {
  url: string;
  status: number;
  contentType: string;
  body: string;
  fetchedAt: string;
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

/** One polite request: descriptive UA, timeout, no retries, the host's crawl delay if declared. */
export async function politeFetch(
  src: Pick<StatusSourceConfig, 'url' | 'method' | 'headers' | 'body' | 'crawl_delay_seconds'>,
  timeoutMs = 30_000,
): Promise<FetchResult> {
  await honourCrawlDelay(src.url, src.crawl_delay_seconds);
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
    fetchedAt: new Date().toISOString(),
  };
}

export const PAGE_SEPARATOR = '\n<!-- skiable:page -->\n';

/** Fetches a source; a paginated one page by page, one at a time with a pause, joined with PAGE_SEPARATOR.
 *  Stops at the first page without the "more" marker, an error status, or max_pages. */
export async function fetchSource(src: StatusSourceConfig, pauseMs = 1000): Promise<FetchResult> {
  const p = src.paginate;
  if (!p) return politeFetch(src);
  const bodies: string[] = [];
  let last: FetchResult | undefined;
  for (let page = p.from; page < p.from + p.max_pages; page++) {
    if (last) await new Promise((r) => setTimeout(r, pauseMs));
    const fill = (s?: string) => s?.replaceAll('{page}', String(page));
    last = await politeFetch({ ...src, url: fill(src.url)!, body: fill(src.body) });
    if (last.status >= 400) return last;
    bodies.push(last.body);
    if (!last.body.includes(p.more_marker)) return { ...last, url: src.url, body: bodies.join(PAGE_SEPARATOR) };
  }
  throw new Error(`${src.name}: still more pages after ${p.max_pages}; raise paginate.max_pages`);
}

export function extensionFor(contentType: string, body: string): string {
  if (contentType.includes('json') || /^\s*[[{]/.test(body)) return 'json';
  if (contentType.includes('xml') && !contentType.includes('html')) return 'xml';
  return 'html';
}
