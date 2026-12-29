import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('isosyote'));
const count = (kind: string) => {
  const states = items.filter((i) => i.kind === kind).map((i) => i.status);
  return Object.fromEntries([...new Set(states)].map((s) => [s, states.filter((x) => x === s).length]));
};
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('isosyote adapter', () => {
  it('reads the slopes and lifts from its only file, without the tube carousel', () => {
    expect(count('run')).toEqual({ open: 12, closed: 6 });
    expect(count('lift')).toEqual({ open: 7 });
    expect(find('lift', '8')).toBeUndefined();
    expect(find('run', '1')).toMatchObject({ source_name: 'Rome', status: 'open' });
    expect(adapter.sourceChangedAt!(loadFixtures('isosyote'))).toBeUndefined();
  });
});
