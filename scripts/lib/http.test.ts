import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSource, PAGE_SEPARATOR, politeFetch, requestBudget } from './http.ts';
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
    serve({ 'p=2': [200, 'hasMore'], 'p=3': [404, 'gone'] });
    expect(await fetchSource(src, 0)).toMatchObject({ status: 404, body: 'gone' });
    serve({ 'p=2': [200, 'hasMore'], 'p=3': [200, 'hasMore'], 'p=4': [200, 'hasMore'] });
    await expect(fetchSource(src, 0)).rejects.toThrow(/max_pages/);
  });
});

describe('fetchSource with stop_at', () => {
  /** A body in chunks, and how many of them were read. */
  function stream(chunks: string[], status = 200) {
    const sent: string[] = [];
    const body = new ReadableStream<Uint8Array>(
      {
        pull(c) {
          const chunk = chunks[sent.length];
          if (chunk === undefined) return c.close();
          sent.push(chunk);
          c.enqueue(new TextEncoder().encode(chunk));
        },
      },
      { highWaterMark: 0 },
    );
    vi.stubGlobal('fetch', async () => new Response(body, { status }));
    return sent;
  }
  const page: StatusSourceConfig = { key: 'map', name: 'Map', url: 'https://example.test/map', stop_at: '<svg' };

  it('reads up to the marker, even when it is split, and leaves the rest', async () => {
    const sent = stream(['items é <s', 'vg><path/>', 'more', 'and more']);
    expect((await fetchSource(page, 0)).body).toBe('items é ');
    expect(sent).toHaveLength(2);
  });

  it('returns the whole page when the marker is missing', async () => {
    stream(['items ', 'only']);
    expect((await fetchSource(page, 0)).body).toBe('items only');
  });
});

describe('fetchSource with follow_link', () => {
  const daily: StatusSourceConfig = { key: 'day', name: 'Day', url: 'https://example.test/', follow_link: 'https://example.test/day/' };
  const site = (pages: Record<string, string>) => {
    const fetchMock = vi.fn(async (url: string) => new Response(pages[url] ?? '', { status: url in pages ? 200 : 404 }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };

  it('returns the first page linked under that address, also from a relative link', async () => {
    const front = '<a href="/other/">x</a> <a href="mailto:a@example.test">x</a> <a class="b" href="/day/2/">today</a> <a href="/day/1/">before</a>';
    const fetchMock = site({ 'https://example.test/': front, 'https://example.test/day/2/': 'open' });
    expect((await fetchSource(daily, 0)).body).toBe('open');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails when the link is missing, and returns either page's error", async () => {
    site({ 'https://example.test/': '<a href="/other/">x</a>' });
    await expect(fetchSource(daily, 0)).rejects.toThrow('no link to https://example.test/day/');
    site({ 'https://example.test/': '<a href="/day/3/">x</a>' });
    expect((await fetchSource(daily, 0)).status).toBe(404);
    site({});
    expect((await fetchSource(daily, 0)).status).toBe(404);
  });
});

describe('a request that fails', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const refused = () => new TypeError('fetch failed', {
    cause: Object.assign(new AggregateError([new Error('connect ETIMEDOUT 192.0.2.1:443'), new Error('connect ENETUNREACH 2001:db8::1:443')], ''), { code: 'ETIMEDOUT' }),
  });
  const limited = (retryAfter?: string) => () => new Response('', { status: 429, headers: retryAfter ? { 'retry-after': retryAfter } : {} });

  /** Answers the requests in turn, then OK, and returns what each caller got and when each request was sent. */
  async function run(answers: (() => Response | Error)[], { requests = 1, minutes = 8 } = {}) {
    const start = Date.now();
    const times: number[] = [];
    vi.stubGlobal('fetch', async () => {
      times.push((Date.now() - start) / 1000);
      const answer = answers.shift()?.() ?? new Response('ok');
      if (answer instanceof Error) throw answer;
      return answer;
    });
    const budget = requestBudget(8, minutes * 60_000);
    const all = Promise.all(Array.from({ length: requests }, (_, i) =>
      politeFetch({ url: `https://flaky.test/${i}` }, undefined, budget).then((r) => r.status, (e: Error) => e.message)));
    await vi.runAllTimersAsync();
    return { got: await all, times };
  }

  it('is tried again after a network error or a server error', async () => {
    expect(await run([refused, () => new Response('', { status: 502 })])).toEqual({ got: [200], times: [0, 2, 7] });
  });

  it('gives up after three tries, says why, and tries the next request to that website once', async () => {
    const { got, times } = await run(Array(4).fill(refused), { requests: 3 });
    const why = 'fetch failed: connect ETIMEDOUT 192.0.2.1:443; connect ENETUNREACH 2001:db8::1:443';
    expect(got).toEqual([`${why} (tried 3 times)`, why, 200]);
    expect(times).toEqual([0, 2, 7, 7, 7]);
  });

  it('is not tried again when that would not help, or when the time for fetching would be up', async () => {
    expect(await run([() => new Response('', { status: 404 })])).toEqual({ got: [404], times: [0] });
    expect(await run([() => new DOMException('timed out', 'TimeoutError')])).toEqual({ got: ['timed out'], times: [0] });
    expect((await run([refused], { minutes: 1 / 60 })).times).toEqual([0]);
  });

  it('waits as long as a rate limit asks when that is short', async () => {
    expect(await run([limited('12')])).toEqual({ got: [200], times: [0, 12] });
    expect(await run([limited(new Date(Date.now() + 20_000).toUTCString())])).toMatchObject({ got: [200], times: [0, expect.closeTo(20, -0.5)] });
  });

  it('leaves a rate limit without a time, or with a long one, for the next run', async () => {
    expect(await run([limited()])).toEqual({ got: [429], times: [0] });
    const { got, times } = await run([limited('600')], { requests: 2 });
    expect(got).toEqual([429, expect.stringContaining('flaky.test asked to wait until')]);
    expect(times).toEqual([0]);
  });
});

describe('crawl_delay_seconds', () => {
  afterEach(() => vi.useRealTimers());

  it('spaces requests to the same website, with or without www, but not to others', async () => {
    vi.useFakeTimers();
    const times: [string, number][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (times.push([new URL(url).host, Date.now()]), new Response('ok'))));
    const t0 = Date.now();
    const get = (url: string) => politeFetch({ url, crawl_delay_seconds: 10 });
    const all = Promise.all([get('https://slow.test/a'), get('https://www.slow.test/b'), get('https://other.test/c')]);
    await vi.runAllTimersAsync();
    await all;
    expect(times.map(([h, t]) => [h, t - t0])).toEqual([['slow.test', 0], ['other.test', 0], ['www.slow.test', 10_000]]);
  });
});
