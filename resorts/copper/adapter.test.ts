import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('copper');
const raw = loadFixtures('copper');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, name: string) => items.find((i) => i.kind === kind && i.source_name === name);

describe('copper adapter', () => {
  it('counts the open lifts and runs', () => {
    expect(runs).toHaveLength(172);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(124);
    expect(runs.filter((r) => r.status === 'unknown')).toHaveLength(4);
    expect(lifts).toHaveLength(24);
    expect(lifts.filter((l) => l.status !== 'open').map((l) => l.source_name)).toEqual(['Celebrity Ridge']);
  });

  it('reads states, areas and hours', () => {
    expect(find('run', 'Bittersweet (U)')).toMatchObject({ status: 'open' });
    expect(find('run', 'Bittersweet (L)')).toMatchObject({ status: 'closed' });
    expect(find('run', 'Boulderado')).toMatchObject({ status: 'closed', sector: 'Tucker Mountain' });
    expect(find('lift', 'Three Bears')).toMatchObject({ status: 'open', hours: { opens: '09:00', closes: '14:30' } });
  });

  it("doesn't take the tubing hill's evening hours for the resort's", () => {
    expect(find('lift', 'Stinger/Tubing Hill')?.hours).toEqual({ opens: '10:00', closes: '19:00' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00' }]);
  });
});
