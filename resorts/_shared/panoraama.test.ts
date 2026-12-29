import { describe, expect, it } from 'vitest';
import { panoraamaAdapter, type PanoraamaMap } from './panoraama.ts';
import { loadResortConfig, resortIds } from '../../scripts/lib/resorts.ts';

const map: PanoraamaMap = { base: 'base', today: { run: 'runs' }, prefix: 'hs', run: '_ri', lift: '_hi' };
/** One row's assignments, as in the files. */
const row = (id: string, number: string, name: string, state: string, opens = '10:00', closes = '18:00') =>
  `var ${id}='${number}';\r\nvar ${id}_nimi='${name}';\r\nvar ${id}_extra1='${opens}';\r\nvar ${id}_extra2='${closes}';\r\nvar ${id}_avoinna='${state}';\r\n`;
const lift = row('hs_1_hi', 'A', 'Kelo / Kelo', 'Open');
const parse = (base: string, options: Partial<PanoraamaMap> = {}, runs = '// nothing') =>
  panoraamaAdapter('test', [{ ...map, ...options }]).parse({ base, runs });
const runs = (...args: Parameters<typeof parse>) => parse(...args).filter((i) => i.kind === 'run');

describe('panoraama adapter', () => {
  it('takes the Finnish name without its notes', () => {
    const names = ['Kuru / Kuru', 'Helppo * / Easy *', 'Rome /Eturinne / Front slope /', 'Panorama /- Avaustavoite tammikuu / Panorama /- Opening target January', 'Pollenpotku (luonnonlumella) / Pollenpotku (Natural Snow Slope)'];
    expect(runs(names.map((n, i) => row(`hs_${i + 1}_ri`, `${i + 1}`, n, 'Open')).join('') + lift).map((i) => i.source_name)).toEqual(['Kuru', 'Helppo', 'Rome', 'Panorama', 'Pollenpotku']);
  });

  it("lets today's file replace the hours and the state, but not its conditional lines", () => {
    const base = row('hs_1_ri', '1', 'Kuru', 'Open') + row('hs_2_ri', '2', 'Kelo', 'Open') + lift;
    const today = " hs_1_ri_extra1='11:00';\r\nif (hs_1_ri_extra1=='') hs_1_ri_avoinna='Closed';\r\n hs_2_ri_avoinna='Closed';\r\n";
    expect(runs(base, {}, today)).toMatchObject([{ status: 'open', hours: { opens: '11:00', closes: '18:00' } }, { status: 'closed' }]);
  });

  it('closes what has no opening time, and what has no closing time where the map does that', () => {
    const base = row('hs_1_ri', '1', 'Kuru', 'Open', 'x') + row('hs_2_ri', '2', 'Kelo', 'Open', '10:00', '') + lift;
    expect(runs(base).map((i) => i.status)).toEqual(['closed', 'open']);
    expect(runs(base, { needsClosingTime: true }).map((i) => i.status)).toEqual(['closed', 'closed']);
  });

  it('keeps items of the same name and maps with the same numbers apart when asked', () => {
    const base = row('hs_1_ri', '4', 'Helppo * / Easy *', 'Open') + row('hs_2_ri', '7', 'Helppo * / Easy way down', 'Closed') + row('hs_3_ri', '8', 'Expert', 'Open') + lift;
    const items = parse(base, { numberRepeatedNames: true, idPrefix: 'north-', liftNumbers: true, skip: ({ number }) => number === '8' });
    expect(items.map((i) => [i.source_id, i.source_name])).toEqual([['north-4', 'Helppo 4'], ['north-7', 'Helppo 7'], ['north-A', 'Kelo']]);
  });

  it("reads Levi's variable names", () => {
    const base = "var le_1_rinne='1';\nvar le_1_nimi='E.1';\nvar le_1_extra1='09:30';\nvar le_1_extra2='19:00';\nvar le_1_avoinna='Open';\nvar le_1_hissi='1';\nvar le_1_hissin_nimi='N North tuolihissi / N North chairlift';\nvar le_1_hissi_extra1='09:30';\nvar le_1_hissi_extra2='19:00';\nvar le_1_hissi_avoinna='On';\n";
    expect(parse(base, { today: undefined, prefix: 'le', run: { number: '_rinne', name: '_nimi', fields: '' }, lift: { number: '_hissi', name: '_hissin_nimi', fields: '_hissi' } })).toMatchObject([
      { kind: 'run', source_name: 'E.1', status: 'open', hours: { opens: '09:30', closes: '19:00' } },
      { kind: 'lift', source_name: 'N North tuolihissi', status: 'open' },
    ]);
  });

  it('gives the oldest of the times the maps were saved, with either kind of year', () => {
    const adapter = panoraamaAdapter('test', [map, { ...map, base: 'other' }]);
    const at = (base: string, other: string) => adapter.sourceChangedAt({ base: `var paivitysaika='${base}';`, other: `var paivitysaika='${other}';` });
    expect(at('28.12.26 18:04', '27.12.2026 10:01')).toBe('2026-12-27T10:01');
    expect(at('28.12.26 18:04', '')).toBeUndefined();
  });

  it('asks for its files slowly, at every resort', () => {
    const sources = resortIds([]).flatMap((id) => loadResortConfig(id).status_sources.filter((s) => s.url.includes('panoraama.com')));
    expect(sources.length).toBeGreaterThan(20);
    expect(sources.filter((s) => (s.crawl_delay_seconds ?? 0) < 8).map((s) => s.url)).toEqual([]);
  });
});
