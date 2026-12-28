import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import adapter from './adapter.ts';

const config = loadResortConfig('kongsberg');
const raw = loadFixtures('kongsberg');
const items = adapter.parse(raw, config);
const find = (name: string) => items.find((i) => i.source_name === name);
const count = (kind: string) => {
  const list = items.filter((i) => i.kind === kind);
  return [list.filter((i) => i.status === 'open').length, list.length];
};

// The page of the evening of 2026-12-28.
describe('kongsberg adapter', () => {
  it("counts the same open lifts and runs as the page's own totals", () => {
    expect(count('lift')).toEqual([4, 5]);
    expect(count('run')).toEqual([8, 9]);
  });

  it('reads the parts of a run separately', () => {
    expect(find('Øvre Konningen')?.status).toBe('open');
    expect(find('Nedre Konningen')?.status).toBe('closed');
    expect(find('Ener Heisen')?.status).toBe('closed');
  });
});
