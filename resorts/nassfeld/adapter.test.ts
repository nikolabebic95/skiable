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
  it('reads the "All" lift and slope tables, and nothing else', () => {
    expect(lifts).toHaveLength(28);
    expect(runs).toHaveLength(41);
    expect(items.find((i) => /Weissensee|Loipe|Rodel|Snowpark|The Snake|Skimovie/.test(i.source_name))).toBeUndefined();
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
