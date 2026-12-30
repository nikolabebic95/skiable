import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import other from '../see/adapter.ts';
import { parseFeed, readFeed } from '../_shared/intermaps.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('kappl');
const names = (items: { kind: string; source_name: string }[]) => items.map((i) => `${i.kind} ${i.source_name}`).sort();
const items = adapter.parse(raw, loadResortConfig('kappl'));

describe('kappl adapter', () => {
  it('shares the feed with See: each item but the toboggan run is in exactly one of the two', () => {
    const others = other.parse(raw, loadResortConfig('see'));
    const all = names(parseFeed(readFeed(raw, 'intermaps', 'kappl'), 'kappl')).filter((n) => n !== 'run Rodelbahn');
    expect(names([...items, ...others])).toEqual(all);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(23);
  });

  it('takes the letters of the piste map as the lift numbers', () => {
    const lifts = items.filter((i) => i.kind === 'lift');
    expect(lifts.map((i) => i.source_id).sort()).toEqual([...'ABCDEFGHIJ']);
    expect(lifts.every((i) => i.status === 'open')).toBe(true);
  });
});
