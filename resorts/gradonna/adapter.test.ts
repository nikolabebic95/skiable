import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('gradonna');
const raw = loadFixtures('gradonna');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const names = (list: typeof items, status: string) => list.filter((i) => i.status === status).map((i) => i.source_id ?? i.source_name).sort();

describe('gradonna adapter', () => {
  it('reads the lifts and runs', () => {
    expect(lifts).toHaveLength(18);
    expect(runs).toHaveLength(35);
  });

  it('keeps runs with the same number and the two Glocknerblick lifts apart', () => {
    expect(runs.filter((r) => r.source_id?.startsWith('17a ')).map((r) => r.source_id)).toEqual(['17a R_102077', '17a R_102078', '17a R_102079']);
    expect(lifts.filter((l) => l.source_name === 'Glocknerblick').map((l) => l.source_id).sort()).toEqual(['L_102037', 'L_102082']);
  });

  it('maps states, and leaves the one the feed doesn\'t know as unknown', () => {
    expect(names(lifts, 'closed')).toEqual(['Gamslift', 'Happeck', 'Zauberteppich II']);
    expect(names(runs, 'closed')).toEqual(['13', '15', '16', '5', '7']);
    expect(names(items, 'unknown')).toEqual(['Kinderland']);
  });
});
