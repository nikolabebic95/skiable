import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { ItemStatus } from '../../scripts/lib/types.ts';

const config = loadResortConfig('hochstuckli');
const raw = loadFixtures('hochstuckli');
const items = adapter.parse(raw, config);
const names = (kind: string, status: ItemStatus) => items.filter((i) => i.kind === kind && i.status === status).map((i) => (i.source_id ? `${i.source_id} ${i.source_name}` : i.source_name));

describe('hochstuckli adapter', () => {
  it('reads the lifts and runs, and leaves the toboggan runs and playgrounds out', () => {
    expect(names('lift', 'closed')).toEqual(['Drehgondelbahn Sattel - Mostelberg', 'Skilift Engelstock', 'Rückführtunnel', 'Rondos Lern- und Spassland']);
    expect(names('run', 'closed')).toEqual(['Engelstock blau', 'Engelstock rot', 'Rondos Lern- und Spassland']);
    expect(items).toHaveLength(7);
  });

  it('reads an open lift, and no state it has not seen', () => {
    const first = (state: string) => adapter.parse({ official: raw.official.replace('element--closed', `element--${state}`) }, config)[0].status;
    expect(first('open')).toBe('open');
    expect(first('in-progress')).toBe('unknown');
  });

  it('reads the time of the states', () => {
    expect(adapter.updatedAt!(raw, config).toISOString()).toBe('2026-12-28T21:00:00.000Z');
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow();
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
