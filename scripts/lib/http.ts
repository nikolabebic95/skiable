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

/** One polite request: descriptive UA, timeout, no retries. */
export async function politeFetch(src: Pick<StatusSourceConfig, 'url' | 'method' | 'headers' | 'body'>, timeoutMs = 30_000): Promise<FetchResult> {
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

export function extensionFor(contentType: string, body: string): string {
  if (contentType.includes('json') || /^\s*[[{]/.test(body)) return 'json';
  if (contentType.includes('xml') && !contentType.includes('html')) return 'xml';
  return 'html';
}
