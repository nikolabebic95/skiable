import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('hochoetzkuehtai');
const raw = loadFixtures('hochoetzkuehtai');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const names = (list: typeof items, status: string) => list.filter((i) => i.status === status).map((i) => i.source_id ?? i.source_name).sort();

describe('hochoetzkuehtai adapter', () => {
  it('reads the lifts and runs of both mountains, without the snow park', () => {
    expect(lifts).toHaveLength(27);
    expect(runs).toHaveLength(53);
    expect(items.some((i) => i.source_name.includes('KPark'))).toBe(false);
  });

  it('keeps the two mountains\' pistes with the same number apart', () => {
    expect(runs.find((r) => r.source_id === '1 R_70191')).toMatchObject({ sector: 'Kühtai', source_name: 'HochAlter' });
    expect(runs.find((r) => r.source_id === '1 R_71687')).toMatchObject({ sector: 'Hochoetz' });
    expect(new Set(runs.filter((r) => r.source_id).map((r) => r.source_id)).size).toBe(runs.filter((r) => r.source_id).length);
  });

  it('gives Kühtai\'s ski routes no piste number', () => {
    expect(runs.find((r) => r.source_name === '1 Gaiskogel')?.source_id).toBeUndefined();
  });

  it('puts every lift and run in a sector', () => {
    expect(lifts.filter((l) => l.sector === 'Hochoetz')).toHaveLength(15);
    expect(lifts.filter((l) => l.sector === 'Kühtai')).toHaveLength(12);
    expect(runs.filter((r) => r.sector === 'Hochoetz')).toHaveLength(21);
  });

  it('maps states', () => {
    expect(names(lifts, 'closed')).toEqual(['7']);
    expect(items.some((i) => i.status === 'unknown')).toBe(false);
    expect(names(runs, 'closed')).toEqual([
      '1 Gaiskogel', '16 R_71696', '2 Hohe Mut', '3 R_70193', '4a', '5 R_70196', '5 R_71717',
      '7 R_70198', 'Skiroute 1', 'Skiroute 2', 'Verbindung', 'WiesBerg-FreeStyle',
    ]);
  });
});
