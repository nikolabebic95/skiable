import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('nassfeld');
const raw = loadFixtures('nassfeld');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('nassfeld adapter', () => {
  it('reads the "All" lift and slope tables, plus the two infrastructure rows that are runs on the map', () => {
    expect(lifts).toHaveLength(28);
    expect(runs).toHaveLength(43);
    expect(items.find((i) => /Weissensee|Loipe|Rodel|Snowpark|Skimovie|The Wave/.test(i.source_name))).toBeUndefined();
    expect(runs.find((r) => r.source_name === 'The Snake')).toMatchObject({ status: 'closed' });
    expect(runs.find((r) => r.source_name === 'Speed Photo Strecke')).toMatchObject({ status: 'closed' });
  });

  it('maps status classes and keeps lift and piste numbers as ids', () => {
    expect(lifts.find((l) => l.source_name === 'Millennium-Express Sektion I')).toMatchObject({ source_id: '32', status: 'open' });
    expect(lifts.find((l) => l.source_name === 'Trogkofelbahn')).toMatchObject({ source_id: '22', status: 'closed' });
    expect(lifts.find((l) => l.source_name === '6er-SB Tressdorfer Almbahn')?.source_id).toBeUndefined();
    expect(runs.find((r) => r.source_name === 'Märchenwiesen Abfahrt (2a)')).toMatchObject({ source_id: '2a', status: 'closed' });
    expect(runs.find((r) => r.source_name === 'Tröglabfahrt (40)')).toMatchObject({ source_id: '40', status: 'open' });
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(20);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(20);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('falls back to the bracketed number in the name unless another slope has it', () => {
    expect(runs.find((r) => r.source_name === 'Kuhalm-Abfahrt (52)')?.source_id).toBe('52');
    expect(runs.find((r) => r.source_name === '80 Carnia-Abschnitt 2')?.source_id).toBe('81');
    expect(runs.find((r) => r.source_name === 'Übungsgelände Tröpolach (81)')?.source_id).toBeUndefined();
    const ids = runs.map((r) => r.source_id).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ slopes: raw.slopes }, config)).toThrow(/missing "lifts"/);
    expect(() => adapter.parse({ lifts: '<html></html>', slopes: raw.slopes }, config)).toThrow(/allLift/);
  });
});

describe('nassfeld hours', () => {
  const hc = loadResortConfig('nassfeld');
  const hraw = loadFixtures('nassfeld');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads the dated resort hours, the Millennium-Express\'s own and Christmas Eve', () => {
    expect(adapter.hours!(hraw, hc)).toEqual([
      { opens: '09:00', closes: '16:00', from: '2026-12-04', to: '2027-02-28' },
      { opens: '08:30', closes: '16:00', from: '2027-03-01', to: '2027-04-04' },
      { opens: '08:30', closes: '16:30', from: '2026-12-04', to: '2027-02-28', item: 'Millennium-Express' },
      { opens: '08:00', closes: '16:30', from: '2027-03-01', to: '2027-04-04', item: 'Millennium-Express' },
      { opens: '09:00', closes: '15:00', from: '2026-12-24', to: '2026-12-24' },
    ]);
  });
});
