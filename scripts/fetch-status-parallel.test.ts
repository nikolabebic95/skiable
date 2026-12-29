import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HoursConfig, ResortStatus, StatusSourceConfig } from './lib/types.ts';

const fake = vi.hoisted(() => ({ root: '', sources: {} as Record<string, Partial<StatusSourceConfig>[]>, interval: undefined as number | undefined, evening: 'live' as 'live' | undefined, hours: undefined as HoursConfig | undefined }));

vi.mock('./lib/resorts.ts', async (original) => ({
  ...(await original<typeof import('./lib/resorts.ts')>()),
  get PUBLIC_DIR() {
    return join(fake.root, 'public');
  },
  get RUNS_DIR() {
    return join(fake.root, 'runs');
  },
  loadResort: async (id: string) => ({
    config: { id, timezone: 'Europe/Vienna', status_sources: fake.sources[id], min_interval_minutes: fake.interval, evening: fake.evening, hours: fake.hours },
    adapter: {
      parse: (raw: Record<string, string>, _config: unknown, failed: (key: string, why: string) => void) => {
        if (raw.north || raw.south) {
          return ['north', 'south'].flatMap((key) => {
            if (raw[key] === 'garbage') failed(key, 'cannot parse');
            return raw[key] && raw[key] !== 'garbage' ? [{ kind: 'run', source_name: key, status: raw[key], source_key: key }] : [];
          });
        }
        if (!raw.main) return [];
        if (raw.main === 'garbage') throw new Error('cannot parse');
        return [{ kind: 'run', source_name: raw.main, status: 'open' }];
      },
      // A page named after a time says it was updated then; the others are always up to date.
      updatedAt: (raw: Record<string, string>) => new Date(Date.parse(raw.main?.slice(1) ?? '') || Date.now() + 60_000),
      sourceChangedAt: (_raw: unknown, _config: unknown, lastModified: Record<string, string>) => lastModified.main,
    },
    overrides: {},
  }),
}));

const { fetchStatus } = await import('./fetch-status.ts');

/** Resorts by id, each with the URLs of its sources (the first one is what the adapter reads). */
function resorts(urls: Record<string, string[]>): string[] {
  for (const [id, list] of Object.entries(urls)) {
    fake.sources[id] = list.map((url, i) => ({ key: i ? `extra${i}` : 'main', name: url, url }));
    const dir = join(fake.root, 'public', 'data', id);
    mkdirSync(dir, { recursive: true });
    for (const kind of ['runs', 'lifts']) writeFileSync(join(dir, `${kind}.geojson`), '{"features":[]}');
  }
  return Object.keys(urls);
}

/** Stubs the network: every request takes a moment, and the most that ran at once is recorded, overall and per site. */
function network(answer: (url: URL) => Response | Promise<Response> = (url) => new Response(url.pathname)) {
  const seen = { urls: [] as string[], most: 0, mostPerSite: 0 };
  const active: string[] = [];
  vi.stubGlobal('fetch', async (href: string) => {
    const url = new URL(href);
    const site = url.host.replace('www.', '');
    seen.urls.push(href);
    active.push(site);
    seen.most = Math.max(seen.most, active.length);
    seen.mostPerSite = Math.max(seen.mostPerSite, active.filter((s) => s === site).length);
    try {
      await new Promise((r) => setTimeout(r, 5));
      return await answer(url);
    } finally {
      active.splice(active.indexOf(site), 1);
    }
  });
  return seen;
}

const NOTHING = 'no status to show: the website keeps failing';
const statusFile = (id: string) => join(fake.root, 'public', 'status', `${id}.json`);
const published = (id: string) => JSON.parse(readFileSync(statusFile(id), 'utf8')) as ResortStatus;
let lines: string[];

beforeEach(() => {
  fake.root = mkdtempSync(join(tmpdir(), 'skiable-'));
  fake.sources = {};
  fake.interval = undefined;
  fake.hours = undefined;
  fake.evening = 'live';
  lines = [];
  vi.stubEnv('SKIABLE_PREVIOUS_URL', '');
  for (const level of ['log', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation((s: string) => void lines.push(s));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(fake.root, { recursive: true, force: true });
});

describe('a resort with an optional source per side', () => {
  const OLD = '2025-01-15T08:00:00.000Z';
  const statuses = (s: ResortStatus) => Object.fromEntries(s.items.map((i) => [i.source_name, i.status]));
  let south: () => Response;

  beforeEach(() => {
    resorts({ a: [] });
    fake.sources.a = ['north', 'south', 'hours'].map((key) => ({ key, name: key, url: `https://${key}.test/`, optional: true }));
    writeFileSync(join(fake.root, 'public', 'data', 'a', 'runs.geojson'), JSON.stringify({ features: [{ properties: { osm: ['way/2'], name: 'south', in_resort: true, uses: ['downhill'] } }] }));
    mkdirSync(join(fake.root, 'public', 'status'), { recursive: true });
    const last = ['north', 'south'].map((key) => ({ kind: 'run', source_name: key, status: 'open', source_key: key, osm_ids: ['way/1'], match: 'name' }));
    writeFileSync(statusFile('a'), JSON.stringify({ resort: 'a', ok: true, fetched_at: OLD, counts: {}, items: last, by_osm: {} }));
    south = () => new Response('gone', { status: 404 });
    network((url) => (url.host === 'south.test' ? south() : url.host === 'north.test' ? new Response('closed') : new Response('9-16')));
  });

  it('keeps the last good status of the side that fails, with its age, until it answers again', async () => {
    for (let run = 0; run < 2; run++) {
      const [summary] = await fetchStatus(['a']);
      expect(statuses(published('a'))).toEqual({ north: 'closed', south: 'open' });
      expect(published('a')).toMatchObject({ ok: true, fetched_at: OLD, error: 'south: HTTP 404', failed_at: expect.any(String), by_osm: { 'way/2': 1 } });
      expect(summary).toMatchObject({ ok: false, fetched_at: OLD, attention: expect.stringContaining('shows an old status') });
    }
    south = () => new Response('closed');
    const [summary] = await fetchStatus(['a']);
    expect(statuses(published('a'))).toEqual({ north: 'closed', south: 'closed' });
    expect(published('a').failed_at).toBeUndefined();
    expect(published('a').fetched_at > OLD).toBe(true);
    expect(summary!.ok).toBe(true);
  });

  it('does the same for a side whose response makes no sense', async () => {
    south = () => new Response('garbage');
    await fetchStatus(['a']);
    expect(statuses(published('a'))).toEqual({ north: 'closed', south: 'open' });
    expect(published('a')).toMatchObject({ fetched_at: OLD, error: 'cannot parse' });
  });

  it('stays up to date when the source that fails has no runs or lifts', async () => {
    south = () => new Response('open');
    fake.sources.a[2].url = 'https://south.test/hours';
    network((url) => (url.pathname === '/hours' ? new Response('gone', { status: 404 }) : new Response('open')));
    const [summary] = await fetchStatus(['a']);
    expect(summary).toMatchObject({ ok: true });
    expect(published('a').failed_at).toBeUndefined();
    expect(published('a').fetched_at > OLD).toBe(true);
  });
});

describe('a resort that shows everything closed in the evening', () => {
  let seen: ReturnType<typeof network>;
  let site: Record<string, string>;
  /** Runs the status job at a time in Vienna (UTC+1). */
  const runAt = async (time: string, opts = {}) => {
    vi.setSystemTime(`${time}:00+01:00`);
    return (await fetchStatus(['a'], opts))[0]!;
  };
  const shown = () => Object.fromEntries(published('a').items.map((i) => [i.source_name, i.status]));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fake.evening = undefined;
    resorts({ a: [] });
    fake.sources.a = ['north', 'south'].map((key) => ({ key, name: key, url: `https://${key}.test/` }));
    site = { north: 'open', south: 'open' };
    seen = network((url) => (site[url.host.split('.')[0]!] ? new Response(site[url.host.split('.')[0]!]) : new Response('gone', { status: 404 })));
  });

  /** A day on which the south side closed at noon because of wind. */
  async function untilEvening() {
    await runAt('2025-01-15T11:47');
    site.south = 'closed';
    await runAt('2025-01-15T14:47');
    site.north = 'closed';
    await runAt('2025-01-15T16:17');
    expect(shown()).toEqual({ north: 'closed', south: 'closed' });
    return runAt('2025-01-15T17:17');
  }

  it('shows its last status from before closing until the morning, without asking the website', async () => {
    await untilEvening();
    const asked = seen.urls.length;
    for (const time of ['2025-01-15T20:17', '2025-01-16T02:17', '2025-01-16T07:47']) {
      const summary = await runAt(time);
      expect(shown()).toEqual({ north: 'open', south: 'closed' });
      expect(published('a')).toMatchObject({ fetched_at: '2025-01-15T13:47:00.000Z', kept: { since: '2025-01-15T16:17:00.000Z', until: '2025-01-16T07:00:00.000Z' } });
      expect(summary).toMatchObject({ ok: true });
      expect(summary.attention).toBeUndefined();
    }
    expect(seen.urls).toHaveLength(asked);
    await runAt('2025-01-16T08:17');
    expect(shown()).toEqual({ north: 'closed', south: 'closed' });
    expect(published('a').kept).toBeUndefined();
  });

  it('waits for the opening time the resort publishes', async () => {
    fake.hours = { source: { name: 'Hours', url: 'https://hours.test/' }, periods: [{ opens: '09:30', closes: '17:00' }] };
    await untilEvening();
    await runAt('2025-01-16T09:17');
    expect(shown()).toEqual({ north: 'open', south: 'closed' });
    await runAt('2025-01-16T09:47');
    expect(shown()).toEqual({ north: 'closed', south: 'closed' });
  });

  it('reports a website that fails in the morning, once it has failed for a few hours', async () => {
    await untilEvening();
    site = {};
    const first = await runAt('2025-01-16T08:17');
    expect(published('a')).toMatchObject({ ok: true, fetched_at: '2025-01-15T13:47:00.000Z', error: expect.stringContaining('404') });
    expect([first.ok, first.attention]).toEqual([false, undefined]);
    expect(await runAt('2025-01-16T11:17')).toMatchObject({ attention: expect.stringContaining('shows an old status'), attention_since: '2025-01-16T07:00:00.000Z' });
  });

  it('keeps reporting a website that was already failing before closing time', async () => {
    await runAt('2025-01-15T11:47');
    site = {};
    await runAt('2025-01-15T14:47');
    expect(await runAt('2025-01-15T17:17')).toMatchObject({ ok: false, attention: expect.stringContaining('shows an old status'), attention_since: '2025-01-15T10:47:00.000Z' });
  });

  it("stays live with evening: live", async () => {
    fake.evening = 'live';
    await untilEvening();
    expect(shown()).toEqual({ north: 'closed', south: 'closed' });
  });

  it('is still shown as kept after the weekly matching, which asks the website at night', async () => {
    await untilEvening();
    const asked = seen.urls.length;
    await runAt('2025-01-16T03:00', { matchReport: true });
    expect(seen.urls.length).toBeGreaterThan(asked);
    expect(shown()).toEqual({ north: 'open', south: 'closed' });
  });
});

describe('fetching many resorts', () => {
  it('sends at most 8 requests at once, and keeps the order of the resorts', async () => {
    const seen = network();
    const ids = resorts(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`r${i}`, [`https://site${i}.test/x`]])));
    const summary = await fetchStatus(ids);
    expect(seen.most).toBe(8);
    expect(summary.map((s) => [s.resort, s.ok])).toEqual(ids.map((id) => [id, true]));
  });

  it("links to a source's page instead of its data when it has one", async () => {
    network();
    resorts({ a: ['https://api.test/a', 'https://other.test/a'] });
    fake.sources.a[0].page_url = 'https://site.test/a';
    await fetchStatus(['a']);
    expect(published('a').source.map((s) => s.url)).toEqual(['https://site.test/a', 'https://other.test/a']);
  });

  it('never sends a website two requests at once, and fetches a shared source once', async () => {
    const seen = network();
    const ids = resorts({
      a: ['https://shared.test/a', 'https://shared.test/common'],
      b: ['https://www.shared.test/b', 'https://shared.test/common'],
      c: ['https://shared.test/common'],
      d: ['https://other.test/d'],
    });
    const summary = await fetchStatus(ids);
    expect(summary.every((s) => s.ok)).toBe(true);
    expect(seen.mostPerSite).toBe(1);
    expect(seen.most).toBe(2);
    expect(seen.urls.toSorted()).toEqual(
      ['https://other.test/d', 'https://shared.test/a', 'https://shared.test/common', 'https://www.shared.test/b'].toSorted(),
    );
  });

  it('asks the deployed site for earlier results one at a time too', async () => {
    vi.stubEnv('SKIABLE_PREVIOUS_URL', 'https://skiable.test');
    const seen = network((url) => new Response(url.pathname, { status: url.host === 'skiable.test' ? 404 : 200 }));
    await fetchStatus(resorts({ a: ['https://a.test/'], b: ['https://b.test/'], c: ['https://c.test/'] }));
    expect(seen.urls.filter((u) => u.startsWith('https://skiable.test/'))).toHaveLength(3);
    expect(seen.mostPerSite).toBe(1);
  });

  it('publishes the others while one website hangs, even when more resorts than slots wait for it', async () => {
    let release!: () => void;
    const hanging = new Promise<void>((r) => (release = r));
    network(async (url) => {
      if (url.host === 'slow.test') await hanging;
      return new Response(url.pathname);
    });
    const ids = resorts({ s1: ['https://slow.test/1'], s2: ['https://slow.test/2'], s3: ['https://slow.test/3'], ok1: ['https://a.test/'], ok2: ['https://b.test/'] });
    const run = fetchStatus(ids, { requestsAtOnce: 2 });
    await vi.waitFor(() => expect([published('ok1').ok, published('ok2').ok]).toEqual([true, true]));
    expect(() => published('s1')).toThrow();
    release();
    expect((await run).map((s) => s.resort)).toEqual(ids);
  });

  it('keeps failures to their own resort, with each resort\'s log lines together', async () => {
    network((url) => {
      if (url.host === 'down.test') throw new Error('connection refused');
      if (url.host === 'busy.test') return new Response('busy', { status: 503 });
      return new Response(url.host === 'odd.test' ? 'garbage' : 'Some run');
    });
    const ids = resorts({ down: ['https://down.test/'], busy: ['https://busy.test/'], odd: ['https://odd.test/'], corrupt: ['https://down.test/2'], fine: ['https://fine.test/'], next: ['https://down.test/3'] });
    mkdirSync(join(fake.root, 'public', 'status'), { recursive: true });
    writeFileSync(statusFile('corrupt'), '{"ok":tr');
    const last = { resort: 'busy', ok: true, fetched_at: '2025-01-15T08:00:00Z', counts: {}, items: [], by_osm: {} };
    writeFileSync(statusFile('busy'), JSON.stringify(last));
    const summary = await fetchStatus(ids, { retryPausesMs: [1, 1] });
    expect(summary.map((s) => [s.resort, s.ok])).toEqual([['down', false], ['busy', false], ['odd', false], ['corrupt', false], ['fine', true], ['next', false]]);
    expect(published('busy')).toMatchObject({ ...last, error: 'https://busy.test/: HTTP 503' });
    expect(summary.map((s) => s.attention)).toEqual([NOTHING, expect.stringContaining('shows an old status'), NOTHING, NOTHING, undefined, NOTHING]);
    expect(published('fine').items[0]).toMatchObject({ source_name: 'Some run', status: 'open' });
    const at = lines.findIndex((l) => l.startsWith('busy: FAILED'));
    expect(lines[at + 1]).toBe('busy: keeping last good status from 2025-01-15T08:00:00Z');
  });

  it('tells the match report which optional source failed, except for the hours page', async () => {
    network((url) => new Response('Some run', { status: url.host === 'down.test' ? 404 : 200 }));
    const ids = resorts({ part: ['https://a.test/', 'https://down.test/'], hours: ['https://b.test/', 'https://down.test/'], fine: ['https://c.test/', 'https://d.test/'] });
    for (const id of ids) fake.sources[id]![1]!.optional = true;
    fake.sources.hours![1]!.key = 'hours';
    const summary = await fetchStatus(ids, { matchReport: true });
    expect(summary.every((s) => s.ok)).toBe(true);
    const failed = ids.map((id) => JSON.parse(readFileSync(join(fake.root, 'public', 'data', id, 'match-report.json'), 'utf8')).failed_sources);
    expect(failed).toEqual([[expect.stringContaining('404')], undefined, undefined]);
  });

  it('remembers since when a resort without a good status has been failing', async () => {
    network(() => new Response('gone', { status: 404 }));
    const ids = resorts({ a: ['https://a.test/'] });
    const [first] = await fetchStatus(ids);
    await new Promise((r) => setTimeout(r, 5));
    const [second] = await fetchStatus(ids);
    expect(second!.fetched_at > first!.fetched_at).toBe(true);
    expect(second!.attention_since).toBe(first!.fetched_at);
  });

  it("tries again to read a failed resort's last good status from the deployed site", async () => {
    vi.stubEnv('SKIABLE_PREVIOUS_URL', 'https://skiable.test');
    let tries = 0;
    network((url) => {
      if (url.host === 'down.test') return new Response('gone', { status: 404 });
      if (++tries < 3) return new Response('busy', { status: 503 });
      return Response.json({ resort: 'a', ok: true, fetched_at: '2025-01-15T08:00:00Z', counts: {}, items: [], by_osm: {} });
    });
    await fetchStatus(resorts({ a: ['https://down.test/'] }), { retryPausesMs: [1, 1] });
    expect(published('a')).toMatchObject({ ok: true, fetched_at: '2025-01-15T08:00:00Z', error: expect.stringContaining('404') });
  });

  it('keeps flagging a frozen source when its status is republished without fetching', async () => {
    fake.interval = 30;
    const ids = resorts({ a: ['https://a.test/'] });
    mkdirSync(join(fake.root, 'public', 'status'), { recursive: true });
    const last = { resort: 'a', ok: true, fetched_at: new Date().toISOString(), source_updated_at: '2025-01-15T08:00:00.000Z', counts: {}, items: [], by_osm: {} };
    writeFileSync(statusFile('a'), JSON.stringify(last));
    const seen = network();
    const [summary] = await fetchStatus(ids);
    expect(seen.urls).toEqual([]);
    expect(summary).toMatchObject({ ok: true, attention: expect.stringContaining('may be frozen'), attention_since: last.source_updated_at });
  });

  it("publishes a resort without a status source as such, not as a failure", async () => {
    const seen = network();
    const [summary] = await fetchStatus(resorts({ a: [] }));
    expect(seen.urls).toEqual([]);
    expect(summary).toMatchObject({ ok: true, no_source: true });
    expect(summary!.attention ?? summary!.undated).toBeUndefined();
    expect(published('a')).toMatchObject({ ok: true, no_source: true, source: [], items: [] });
  });

  it('stops fetching when the time is up and keeps the last good status', async () => {
    const seen = network();
    const ids = resorts({ a: ['https://a.test/'] });
    mkdirSync(join(fake.root, 'public', 'status'), { recursive: true });
    writeFileSync(statusFile('a'), JSON.stringify({ resort: 'a', ok: true, fetched_at: '2025-01-15T08:00:00Z', counts: {}, items: [], by_osm: {} }));
    const [summary] = await fetchStatus(ids, { maxFetchMs: 0 });
    expect(seen.urls).toEqual([]);
    expect(summary).toMatchObject({ ok: false, error: expect.stringContaining('not fetched') });
    expect(published('a')).toMatchObject({ ok: true, fetched_at: '2025-01-15T08:00:00Z' });
  });

  it('dates a status by when its website was asked, not by when the run started', async () => {
    network();
    const [first, second] = await fetchStatus(resorts({ a: ['https://shared.test/a'], b: ['https://shared.test/b'] }));
    expect(Date.parse(second!.fetched_at)).toBeGreaterThan(Date.parse(first!.fetched_at));
  });

  it('dates a status by when its source was last updated, if that was before it was asked', async () => {
    network();
    const [stuck, ahead] = await fetchStatus(resorts({ a: ['https://a.test/2025-01-15T08:00:00Z'], b: ['https://b.test/now'] }));
    expect(stuck!.fetched_at).toBe('2025-01-15T08:00:00.000Z');
    expect(Date.parse(ahead!.fetched_at)).toBeLessThanOrEqual(Date.now());
  });
});
