import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('muttereralm');
const parse = (intermaps: string) => adapter.parse({ intermaps }, loadResortConfig('muttereralm'));

describe('muttereralm adapter', () => {
  it('reads runs and lifts with their state', () => {
    const items = parse(raw.intermaps);
    expect(items.filter((i) => i.kind === 'run' && i.status === 'open').map((i) => i.source_id).sort()).toEqual(['1', '1a', '3', '3a', '4', '6']);
    expect(items.filter((i) => i.kind === 'lift' && i.status === 'open')).toHaveLength(5);
  });

  it('makes the two parts of a line unknown when they disagree', () => {
    const feed = JSON.parse(raw.intermaps);
    const valley = feed.slopes.find((s: { popup: { title: string } }) => s.popup.title.startsWith('1a '));
    valley.status = valley.popup.status = 'closed';
    const items = parse(JSON.stringify(feed));
    expect(items.filter((i) => ['1', '1a', '3'].includes(i.source_id ?? '')).map((i) => [i.source_id, i.status]).sort()).toEqual([['1', 'unknown'], ['1a', 'unknown'], ['3', 'open']]);
  });
});
