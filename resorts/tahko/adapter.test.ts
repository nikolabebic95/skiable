import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('tahko'));
const count = (kind: string) => {
  const states = items.filter((i) => i.kind === kind).map((i) => i.status);
  return Object.fromEntries([...new Set(states)].map((s) => [s, states.filter((x) => x === s).length]));
};
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('tahko adapter', () => {
  it('reads the slopes and lifts, without bike trails, the car park and restaurants', () => {
    expect(count('run')).toEqual({ open: 8, closed: 27 });
    expect(count('lift')).toEqual({ open: 7, closed: 5 });
    expect(items.some((i) => /^(?:P|B\d+|#)$/.test(i.source_id ?? ''))).toBe(false);
    expect(find('lift', '4 & 5')).toMatchObject({ source_name: 'Kisahissit (ankkuri)', status: 'open' });
    expect(find('run', '17')).toMatchObject({ source_name: 'Pollenpotku', status: 'closed' });
  });
});
