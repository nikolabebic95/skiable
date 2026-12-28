import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('ukkohalla'));
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');

// The page of the evening of 2026-12-28.
describe('ukkohalla adapter', () => {
  it('reads the lifts', () => {
    expect(lifts.map((i) => [i.source_name, i.status])).toEqual([
      ['Päähissit (tupla-ankkurit)', 'open'],
      ['Naruhissi', 'open'],
      ['Sompahissi', 'closed'],
      ['Laitarinteiden ankkuri', 'closed'],
    ]);
  });

  it('reads the slopes by number, without the snow parks', () => {
    expect(runs.map((i) => i.source_id)).toEqual(Array.from({ length: 17 }, (_, i) => String(i + 1)));
    expect(runs.filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual(['Perherinne', 'Lastenmaa', 'Tykky', 'Nallenmäki']);
    expect(runs.filter((i) => i.status === 'closed')).toHaveLength(13);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/ukkohalla/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
