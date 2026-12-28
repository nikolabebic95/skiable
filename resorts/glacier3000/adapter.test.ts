import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import other from '../gstaad/adapter.ts';
import { parseFeed, readFeed } from '../_shared/intermaps.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('glacier3000');
const names = (items: { kind: string; source_name: string }[]) => items.map((i) => `${i.kind} ${i.source_name}`).sort();
const items = adapter.parse(raw, loadResortConfig('glacier3000'));

describe('glacier3000 adapter', () => {
  it('shares the feed with Gstaad: each item is in exactly one of the two', () => {
    const others = other.parse(raw, loadResortConfig('gstaad'));
    expect(names([...items, ...others])).toEqual(names(parseFeed(readFeed(raw, 'intermaps', 'glacier3000'), 'glacier3000')));
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(17);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(9);
  });
});
