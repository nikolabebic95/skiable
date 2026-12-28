import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('ruka'));
const count = (kind: string) => {
  const states = items.filter((i) => i.kind === kind).map((i) => i.status);
  return Object.fromEntries([...new Set(states)].map((s) => [s, states.filter((x) => x === s).length]));
};
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('ruka adapter', () => {
  it('reads the slopes and lifts, without bike trails, tubing and the Ruka Coaster', () => {
    expect(count('run')).toEqual({ open: 35, closed: 7 });
    expect(count('lift')).toEqual({ open: 19, closed: 3 });
    expect(find('run', '20b')).toBeUndefined();
    expect(items.some((i) => /coaster/i.test(i.source_name))).toBe(false);
    expect(find('lift', 'T')).toMatchObject({ source_name: 'Taikamatto 50m T', status: 'open' });
  });
});
