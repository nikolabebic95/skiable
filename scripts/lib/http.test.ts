import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSource, PAGE_SEPARATOR, politeFetch } from './http.ts';
import type { StatusSourceConfig } from './types.ts';

const src: StatusSourceConfig = {
  key: 'more',
  name: 'More',
  url: 'https://example.test/list',
  method: 'POST',
  body: 'p={page}',
  paginate: { from: 2, more_marker: 'hasMore', max_pages: 3 },
};

function serve(pages: Record<string, [number, string]>) {
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const [status, body] = pages[String(init.body)] ?? [404, ''];
    return new Response(body, { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('fetchSource with paginate', () => {
  it('fetches page after page until one has no "more" marker, and joins them', async () => {
    const fetchMock = serve({ 'p=2': [200, '<tr>a</tr> hasMore'], 'p=3': [200, '<tr>b</tr>'] });
    const res = await fetchSource(src, 0);
    expect(fetchMock.mock.calls.map(([, init]) => init.body)).toEqual(['p=2', 'p=3']);
    expect(res.body).toBe(`<tr>a</tr> hasMore${PAGE_SEPARATOR}<tr>b</tr>`);
  });

  it('returns the failing page as is, and refuses to stop silently at max_pages', async () => {
    serve({ 'p=2': [200, 'hasMore'], 'p=3': [503, 'busy'] });
    expect(await fetchSource(src, 0)).toMatchObject({ status: 503, body: 'busy' });
    serve({ 'p=2': [200, 'hasMore'], 'p=3': [200, 'hasMore'], 'p=4': [200, 'hasMore'] });
    await expect(fetchSource(src, 0)).rejects.toThrow(/max_pages/);
  });
});

describe('crawl_delay_seconds', () => {
  afterEach(() => vi.useRealTimers());

  it('spaces requests to the same host, but not to other hosts', async () => {
    vi.useFakeTimers();
    const times: [string, number][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (times.push([new URL(url).host, Date.now()]), new Response('ok'))));
    const t0 = Date.now();
    const get = (url: string) => politeFetch({ url, crawl_delay_seconds: 10 });
    const all = Promise.all([get('https://slow.test/a'), get('https://slow.test/b'), get('https://other.test/c')]);
    await vi.runAllTimersAsync();
    await all;
    expect(times.map(([h, t]) => [h, t - t0])).toEqual([['slow.test', 0], ['other.test', 0], ['slow.test', 10_000]]);
  });
});
