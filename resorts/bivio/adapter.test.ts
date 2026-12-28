import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import other from '../savognin/adapter.ts';
import { parseFeed, readFeed } from '../_shared/intermaps.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('bivio');
const names = (items: { kind: string; source_name: string }[]) => items.map((i) => `${i.kind} ${i.source_name}`).sort();
const items = adapter.parse(raw, loadResortConfig('bivio'));

describe('bivio adapter', () => {
  it('shares the feed with Savognin: each item is in exactly one of the two', () => {
    const others = other.parse(raw, loadResortConfig('savognin'));
    expect(names([...items, ...others])).toEqual(names(parseFeed(readFeed(raw, 'intermaps', 'bivio'), 'bivio')));
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(16);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(4);
  });
});
