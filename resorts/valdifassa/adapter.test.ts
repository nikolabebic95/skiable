import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('valdifassa');
const raw = loadFixtures('valdifassa');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('valdifassa adapter', () => {
  it('parses lifts and their de-duplicated slopes from all four area pages', () => {
    expect(lifts).toHaveLength(54);
    expect(runs).toHaveLength(91);
    // Belvedere's page: "20 / 33 Open slopes, 20 / 23 Open ski lifts".
    const belvedere = items.filter((i) => i.sector === 'belvedere');
    expect(belvedere.filter((i) => i.kind === 'run').map((r) => r.status).filter((s) => s === 'open')).toHaveLength(20);
    expect(belvedere.filter((i) => i.kind === 'run')).toHaveLength(33);
    expect(belvedere.filter((i) => i.kind === 'lift')).toHaveLength(23);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items', () => {
    expect(lifts[0]).toMatchObject({ source_name: 'Canazei - Pecol', status: 'open', raw_status: 'Open; no. 101', sector: 'belvedere' });
    expect(runs.find((r) => r.source_name === 'Col dei Rossi')).toMatchObject({ status: 'open', raw_status: 'Open; LBL_RED; 1673 m' });
  });

  it('tells slopes that share a name apart by their length, and gives no id to the others', () => {
    const ids = runs.filter((r) => r.source_id).map((r) => r.source_id);
    expect(ids).toHaveLength(16);
    expect(new Set(ids).size).toBe(16);
    expect(runs.filter((r) => r.source_name === 'Frommer').map((r) => r.source_id).sort()).toEqual(['Frommer (500 m)', 'Frommer (700 m)']);
    expect(runs.find((r) => r.source_name === 'Variante Frommer')?.source_id).toBeUndefined();
    expect(lifts.every((l) => !l.source_id)).toBe(true);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ ...raw, carezza: undefined as unknown as string }, config)).toThrow(/missing "carezza"/);
    expect(() => adapter.parse({ ...raw, buffaure: '<table><tr><th>Queue</th></tr></table>' }, config)).toThrow(/no lift table on the "buffaure" page/);
  });
});

describe('valdifassa hours', () => {
  const hc = loadResortConfig('valdifassa');
  const hraw = loadFixtures('valdifassa');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads lift hours and gives each run the widest hours of the lifts serving it', () => {
    expect(hours('Col dei Rossi')).toEqual({ opens: '08:30', closes: '16:40' });
    expect(withHours('lift')).toBe(54);
    expect(withHours('run')).toBe(91);
  });
});
