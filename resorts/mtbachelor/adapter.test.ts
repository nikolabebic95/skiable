import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('mtbachelor');
const raw = loadFixtures('mtbachelor');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, name: string) => items.find((i) => i.kind === kind && i.source_name === name);

describe('mtbachelor adapter', () => {
  it('counts the winter lifts and runs before opening', () => {
    expect(runs).toHaveLength(131);
    expect(runs.every((r) => r.status === 'closed')).toBe(true);
    expect(lifts).toHaveLength(14);
    expect(lifts.filter((l) => l.status === 'closed').map((l) => l.source_name)).toEqual(['Summit', 'Northwest']);
    expect(lifts.filter((l) => l.status === 'unknown')).toHaveLength(12);
  });

  it('reads areas and hours', () => {
    expect(find('run', "Ed's Garden (lower)")).toMatchObject({ status: 'closed', sector: 'WESTSIDE' });
    expect(find('lift', 'Skyliner Express')).toMatchObject({ raw_status: 'expected', hours: { opens: '09:00', closes: '16:00' } });
    expect(find('lift', 'Red Chair')?.hours).toBeUndefined(); // "Select Days Only"
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00' }]);
  });

  it('leaves out the summer lifts and the nordic, bike, hiking, snowshoe and uphill trails', () => {
    expect(find('lift', 'Pine Marten (Summer)')).toBeUndefined();
  });
});
