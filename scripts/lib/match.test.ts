import { describe, expect, it } from 'vitest';
import { indexByOsm, matchItems, refVariants, type MapFeature } from './match.ts';
import type { SourceItem } from './types.ts';

const run = (osm: string[], ref?: string, name?: string, extra: Partial<MapFeature> = {}): MapFeature => ({
  kind: 'run', osm, ref, name, in_resort: true, uses: ['downhill'], ...extra,
});
const lift = (osm: string[], name?: string, ref?: string): MapFeature => ({ kind: 'lift', osm, ref, name, in_resort: true });
const item = (kind: 'run' | 'lift', source_name: string, source_id?: string, status: SourceItem['status'] = 'open'): SourceItem => ({
  kind, source_name, source_id, status,
});

describe('refVariants', () => {
  it('splits refs OpenSkiData joined from route relations and reads numbers from names', () => {
    expect(refVariants({ ref: 'The Challenge, Tirol-Runde, 125' })).toEqual(['125']);
    expect(refVariants({ name: 'Skiroute 210' })).toEqual(['210']);
    expect(refVariants({ ref: '6а' })).toEqual(['6a']); // Cyrillic а
  });
});

describe('matchItems', () => {
  it('matches by piste number but never publishes route-relation ids shared with other runs', () => {
    const features = [
      run(['relation/1', 'way/10'], 'The Challenge, 125'),
      run(['relation/1', 'way/20'], 'The Challenge, 7'),
    ];
    const { entries } = matchItems('t', [item('run', '125', '125')], features, {});
    expect(entries[0]).toMatchObject({ match: 'ref', osm_ids: ['way/10'] });
  });

  it('ignores nordic loops that share a piste number', () => {
    const features = [run(['way/1'], '5', 'Loipe', { uses: ['nordic'] }), run(['way/2'], '5', 'Nordabfahrt')];
    expect(matchItems('t', [item('run', '5', '5')], features, {}).entries[0].osm_ids).toEqual(['way/2']);
  });

  it('treats Roman and Arabic numerals as equal and never fuzzy-matches a different number', () => {
    const features = [lift(['way/1'], 'Gletscherjet I'), lift(['way/4'], 'Gletscherjet 4'), lift(['way/9'], 'Kitzlift II')];
    const { entries } = matchItems('t', [item('lift', 'Gletscherjet 1'), item('lift', 'Gletscherjet 2'), item('lift', 'Kitzlift 2')], features, {});
    expect(entries.map((e) => e.osm_ids)).toEqual([['way/1'], [], ['way/9']]);
  });

  it('matches bilingual OSM names and accepts a clear fuzzy winner', () => {
    const features = [lift(['way/1'], 'Мало језеро, Malo jezero'), lift(['way/2'], 'Schneehasen-Lift'), lift(['way/3'], 'Panoramabahn')];
    const { entries } = matchItems('t', [item('lift', 'Malo jezero'), item('lift', 'Schneehasenlift')], features, {});
    expect(entries.map((e) => [e.match, e.osm_ids[0]])).toEqual([['name', 'way/1'], ['fuzzy', 'way/2']]);
  });

  it('matches Japanese names by their characters, not just by the number in them', () => {
    const features = [run(['way/1'], undefined, '第1ゲレンデ'), run(['way/2'], undefined, 'ダイヤモンドゲレンデ')];
    const { entries } = matchItems('t', [item('run', '第1林間コース'), item('run', 'ダイヤモンドゲレンデ')], features, {});
    expect(entries.map((e) => e.osm_ids)).toEqual([[], ['way/2']]);
  });

  it('does not name-match items whose name the source repeats with different statuses', () => {
    const features = [run(['way/1'], undefined, 'Karaman greben')];
    const items = [item('run', 'Karaman greben', '7', 'open'), item('run', 'Karaman greben', '7z', 'closed')];
    expect(matchItems('t', items, features, {}).entries.every((e) => e.match === 'none')).toBe(true);
  });

  it('name-matches a repeated name when every item reports the same status', () => {
    const features = [run(['way/1'], undefined, 'Sef'), run(['way/2'], undefined, 'Sef')];
    const { entries } = matchItems('t', [item('run', 'Sef'), item('run', 'Sef')], features, {});
    expect(entries.map((e) => e.osm_ids)).toEqual([['way/1', 'way/2'], ['way/1', 'way/2']]);
  });

  it('prefers the full name over a feature sharing only a part of it', () => {
    const features = [lift(['way/2'], 'Ortisei - Furnes'), lift(['way/3'], 'Furnes - Seceda')];
    expect(matchItems('t', [item('lift', 'Furnes - Seceda')], features, {}).entries[0].osm_ids).toEqual(['way/3']);
  });

  it('does not match runs that only share the side they name', () => {
    const features = [run(['way/1'], undefined, 'Silk Road - West'), run(['way/2'], undefined, 'Safari - West')];
    const { entries } = matchItems('t', [item('run', 'Ha Ha - West'), item('run', 'Safari - West')], features, {});
    expect(entries.map((e) => e.osm_ids)).toEqual([[], ['way/2']]);
  });

  it('does not match runs that only share the stretch they name', () => {
    const features = [run(['way/1'], undefined, 'Adagio - Lower'), run(['way/2'], undefined, 'Olympic - Lower'), run(['way/3'], undefined, 'Ratfink')];
    const { entries } = matchItems('t', [item('run', 'GS - Lower'), item('run', 'Adagio Lower'), item('run', 'Ratfink - Lower')], features, {});
    expect(entries.map((e) => e.osm_ids)).toEqual([[], ['way/1'], ['way/3']]);
  });

  it('reads past leading piste numbers, parentheses and spelled-out umlauts in OSM names', () => {
    const features = [run(['way/1'], undefined, '54 Pra di Tori'), run(['way/2'], undefined, '[1] Thöni'), lift(['way/3'], 'Saletei (Maria)')];
    const { entries } = matchItems('t', [item('run', 'Pra di Tori'), item('run', 'Thoeni'), item('lift', 'Maria')], features, {});
    expect(entries.map((e) => [e.match, e.osm_ids[0]])).toEqual([['name', 'way/1'], ['name', 'way/2'], ['name', 'way/3']]);
  });

  it('lets overrides win and keeps their OSM ids away from automatic matches', () => {
    const features = [run(['way/1'], '7', 'Hahnkopf'), run(['way/2'], '7', 'Zeller Skiweg')];
    const overrides = { match: { 'run:Hahnkopf-Piste': ['way/1'], 'run:Gone': ['way/404'] }, ignore: { 'run:Rodel': 'toboggan' } };
    const items = [item('run', 'Hahnkopf-Piste'), item('run', '7 Zeller Skiweg', '7'), item('run', 'Rodel')];
    const { entries, report } = matchItems('t', items, features, overrides);
    expect(entries.map((e) => [e.match, e.osm_ids])).toEqual([['override', ['way/1']], ['ref', ['way/2']], ['ignored', []]]);
    expect(report.unused_overrides).toEqual(['run:Gone']);
    expect(report.stale_override_osm_ids).toEqual([{ key: 'run:Gone', osm: 'way/404' }]);
  });

  it('reports regressions against the previous report', () => {
    const before = matchItems('t', [item('lift', 'Krst')], [lift(['way/1'], 'Krst')], {}).report;
    const after = matchItems('t', [item('lift', 'Krst')], [lift(['way/2'], 'Treska')], {}, before).report;
    expect(after.regressions).toEqual([{ key: 'lift:Krst', was: ['way/1'] }]);
    expect(after.unmatched[0].source_name).toBe('Krst');
  });
});

describe('indexByOsm', () => {
  it('shows a feature as open when any source segment of it is open', () => {
    const entries = matchItems('t', [item('run', '1', '1', 'closed'), item('run', '1', '1', 'open')], [run(['way/1'], '1')], {}).entries;
    expect(indexByOsm(entries)).toEqual({ 'way/1': 1 });
  });
});
