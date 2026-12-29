import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('hemsedal'), loadResortConfig('hemsedal'));
const count = (kind: string) => {
  const states = items.filter((i) => i.kind === kind).map((i) => i.status);
  return Object.fromEntries([...new Set(states)].map((s) => [s, states.filter((x) => x === s).length]));
};
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('hemsedal adapter', () => {
  it('reads the lifts and slopes from the page itself, each once', () => {
    expect(count('run')).toEqual({ open: 25, closed: 22 });
    expect(count('lift')).toEqual({ open: 19, closed: 3 });
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
    expect(find('lift', 'l-181')).toMatchObject({ source_name: 'Tindenheisen', status: 'closed' });
    expect(find('run', 's-252')).toMatchObject({ source_name: 'SkiStar Snow Park Red', status: 'open' });
  });
});
