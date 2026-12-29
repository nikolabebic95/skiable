import { describe, expect, it } from 'vitest';
import { matchItems } from './match.ts';
import { checkTiers, overviewHtml, overviewOf, ranked, tierOf, withChanges, type Overview, type OverviewResort, type TiersFile } from './overview.ts';
import type { ItemKind, ResortStatus, SourceItem } from './types.ts';

const resort = { id: 'testberg', name: 'Testberg', country: 'AT' };
const line = { type: 'LineString', coordinates: [[13, 47], [13.1, 47.1], [13.2, 47.2]] };
const area = { type: 'Polygon', coordinates: [line.coordinates] };
const onMap = (osm: string, name?: string, over = {}) =>
  ({ kind: 'run' as ItemKind, osm: [osm], name, in_resort: true, uses: ['downhill'], geometry: line, ...over });
const item = (source_name: string, over: Partial<SourceItem> = {}): SourceItem => ({ kind: 'run', source_name, status: 'open', ...over });

function look(features: ReturnType<typeof onMap>[], items: SourceItem[], { overrides = {}, failed = [] as string[], status = {} as Partial<ResortStatus> } = {}) {
  const { entries, report } = matchItems(resort.id, items, features, overrides);
  if (failed.length) report.failed_sources = failed;
  const by_osm = Object.fromEntries(entries.flatMap((e, i) => e.osm_ids.map((o) => [o, i])));
  return overviewOf({ resort, features, overrides, report, status: { ok: true, items: entries, by_osm, ...status } as ResortStatus });
}

const looked = (id: string, unmatched: number, over: Partial<OverviewResort> = {}): OverviewResort => ({
  id, name: id, country: 'AT', state: 'ok', run_km: 20, on_map: { run: 9, lift: 9 }, listed: { run: 9, lift: 9 }, grey: [], grey_unnamed: 0, ignored: [], stale: [],
  unmatched: Array.from({ length: unmatched }, (_, i) => ({ kind: 'run', name: `Item ${i}`, reason: 'no name match' })),
  ...over,
});
const overview = (...resorts: OverviewResort[]): Overview => ({ generated_at: '2026-01-10T18:00:00.000Z', resorts });

describe('overviewOf', () => {
  it('says why each run and lift is grey, and where it is', () => {
    const r = look(
      [
        onMap('way/1', 'Blue Valley'),
        onMap('way/2', 'North Face'),
        onMap('way/3', 'Old Wood'),
        onMap('way/4', 'Quiet Side'),
        onMap('way/5', 'Top Chair', { kind: 'lift', uses: undefined }),
      ],
      [item('Blue Valley'), item('Nord Fache Zzz'), item('Old Wood'), item('Quiet Side', { status: 'unknown' })],
      { overrides: { ignore: { 'run:Old Wood': 'closed for good' } } },
    );
    expect(r.state).toBe('ok');
    expect(r.grey.map((g) => [g.name, g.why])).toEqual([
      ['Top Chair', 'not_listed'],
      ['North Face', 'unmatched'],
      ['Old Wood', 'left_out'],
      ['Quiet Side', 'no_state'],
    ]);
    expect(r.grey[0]!.at).toBe('47.1,13.1,15.5');
    expect(r.unmatched.map((u) => u.name)).toEqual(['Nord Fache Zzz']);
    expect(r.ignored).toEqual([{ kind: 'run', name: 'Old Wood', reason: 'closed for good' }]);
  });

  it('counts stretches of a run once, and only counts nameless pieces and areas of a run with a status', () => {
    const r = look(
      [onMap('way/1', 'Blue Valley'), onMap('way/2', 'Blue Valley', { geometry: area }), onMap('way/3'), onMap('way/4', 'North Face'), onMap('way/5', 'North Face')],
      [item('Blue Valley')],
      { overrides: { match: { 'run:Blue Valley': ['way/1'] } } },
    );
    expect(r.on_map.run).toBe(2);
    expect(r.grey.map((g) => g.name)).toEqual(['North Face']);
    expect(r.grey_unnamed).toBe(2);
  });

  it("doesn't take a failed source for bad matching", () => {
    const features = [onMap('way/1', 'Blue Valley'), onMap('way/2', 'North Face')];
    expect(look(features, [item('Blue Valley')], { failed: ['North side: timed out'] })).toMatchObject({ state: 'partly_failed', failure: 'North side: timed out' });
    // The failed part kept its last status, and everything was matched after the failure.
    expect(look(features, [item('Blue Valley')], { failed: ['North side: timed out'], status: { failed_at: '2026-01-10T18:00:00Z', error: 'timed out' } }).state).toBe('partly_failed');
    // The status shown is an old one, republished.
    expect(look(features, [item('Blue Valley')], { status: { failed_at: '2026-01-10T18:00:00Z', error: 'HTTP 503' } })).toMatchObject({ state: 'failed', failure: 'HTTP 503', grey: [] });
    expect(look(features, [], { status: { no_source: true } })).toMatchObject({ state: 'no_source', on_map: { run: 2, lift: 0 }, grey: [] });
  });
});

it('measures the downhill runs in the resort, without areas and connections', () => {
  const degree = { type: 'LineString', coordinates: [[13, 47], [13, 48]] };
  const features = [
    onMap('way/1', 'Blue Valley', { geometry: degree }),
    onMap('way/2', undefined, { geometry: { type: 'MultiLineString', coordinates: [degree.coordinates] } }),
    onMap('way/3', 'Wide One', { geometry: area }),
    onMap('way/4', 'Track', { uses: ['nordic'] }),
    onMap('way/5', 'Next Door', { in_resort: false }),
    onMap('way/6', 'Chair', { kind: 'lift' }),
  ];
  expect(look(features, []).run_km).toBe(222);
});

describe('withChanges', () => {
  it('compares with the previous overview, but not across a failure', () => {
    const before = overview(looked('a', 2), looked('b', 0, { state: 'partly_failed' }));
    const [a, b, c] = withChanges([looked('a', 1), looked('b', 1), looked('c', 1)], before);
    expect(a!.changes).toEqual({ newly_grey: [], no_longer_grey: [], newly_unmatched: [], no_longer_unmatched: ['run Item 1'] });
    expect([b!.changes, c!.changes]).toEqual([undefined, undefined]);
  });
});

describe('tiers', () => {
  const tiers: TiersFile = { high: ['b'], low: ['named'], middle_over_km: 100 };

  it('uses the lists first, then the size', () => {
    const tier = (id: string, run_km: number) => tierOf({ id, run_km }, tiers);
    expect([tier('b', 5), tier('named', 500), tier('c', 101), tier('c', 100)]).toEqual(['high', 'low', 'middle', 'low']);
    expect(tierOf({ id: 'c', run_km: 500 }, {})).toBe('low');
    expect(() => checkTiers({ best: ['a'] } as never)).toThrow('"best" must be');
  });

  it('orders by tier and problems together, and by problems alone without tiers', () => {
    const o = overview(looked('a', 40), looked('b', 3), looked('c', 0));
    expect(ranked(o, tiers).map((x) => x.r.id)).toEqual(['b', 'a', 'c']);
    expect(ranked(o).map((x) => x.r.id)).toEqual(['a', 'b', 'c']);
  });

  it('links each name to the map, puts tiers on the page only when given, marks failures and escapes names', () => {
    const o = overview(looked('b', 1, { name: 'B <i>', state: 'partly_failed', failure: 'North side: timed out' }));
    const page = overviewHtml(o, '../');
    expect(page).toMatch(/<summary>.*href="\.\.\/\?resort=b"[^>]*>B &lt;i&gt;<\/a>.*<\/summary>/s);
    expect(page).toContain('PART OF THE SOURCE FAILED');
    expect(page).not.toContain('class="tier');
    expect(overviewHtml(o, '../', tiers)).toContain('class="tier high"');
  });
});
