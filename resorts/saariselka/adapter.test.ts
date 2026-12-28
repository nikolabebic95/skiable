import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('saariselka'));
const count = (kind: string) => {
  const states = items.filter((i) => i.kind === kind).map((i) => i.status);
  return Object.fromEntries([...new Set(states)].map((s) => [s, states.filter((x) => x === s).length]));
};
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('saariselka adapter', () => {
  it('reads the slopes and lifts, without toboggan runs and tubing, and numbers the ones that share a name', () => {
    expect(count('run')).toEqual({ open: 11, closed: 9 });
    expect(count('lift')).toEqual({ open: 3, closed: 3 });
    expect(['1', '2', '3', '21'].map((id) => find('run', id))).toEqual([undefined, undefined, undefined, undefined]);
    expect(find('run', '4')).toMatchObject({ source_name: 'Helppo 4', status: 'open' });
    expect(find('lift', 'K6')).toMatchObject({ source_name: 'Kaunispää ankkurihissi', status: 'closed' });
  });
});
