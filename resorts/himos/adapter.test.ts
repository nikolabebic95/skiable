import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('himos'));
const count = (kind: string) => {
  const states = items.filter((i) => i.kind === kind).map((i) => i.status);
  return Object.fromEntries([...new Set(states)].map((s) => [s, states.filter((x) => x === s).length]));
};
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('himos adapter', () => {
  it('reads the slopes and lifts, without the sledge hill and the touring route, and numbers the ones that share a name', () => {
    expect(count('run')).toEqual({ open: 11, closed: 17 });
    expect(count('lift')).toEqual({ open: 7, closed: 10 });
    expect(['31', 'S'].map((id) => find('run', id))).toEqual([undefined, undefined]);
    expect(find('lift', '2')).toMatchObject({ source_name: 'Ankkurihissi 2', status: 'closed' });
    expect(find('run', '1-2')).toMatchObject({ source_name: 'North Park 1-2', status: 'closed' });
  });
});
