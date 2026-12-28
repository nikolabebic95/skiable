import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sugarbush');
const items = adapter.parse(loadFixtures('sugarbush'), config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('sugarbush adapter', () => {
  it("agrees with the report's own totals: 19 of 111 trails, without the 28 glades, and 6 of 16 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([19, 111 + 28]);
    expect([count('lift', 'open'), count('lift')]).toEqual([6, 16]);
  });

  it('says which mountain an item is on', () => {
    expect(find('Super Bravo Express Quad')?.sector).toBe('Lincoln Peak · Gadd Peak');
    expect(find('Inverness Quad')?.sector).toBe('Mt. Ellen · Inverness Peak');
    expect(find('Summit Quad')?.sector).toBe('Mt. Ellen');
    expect(find("Heaven's Gate Quad")?.sector).toBe('Lincoln Peak');
  });

  it('splits the glades between the mountains, except the ones the map does not have', () => {
    const glades = items.filter((i) => i.sector?.endsWith('Wooded Areas'));
    const on = (sector: string) => glades.filter((i) => i.sector === sector).length;
    expect([on('Mt. Ellen · Wooded Areas'), on('Lincoln Peak · Wooded Areas'), on('Wooded Areas')]).toEqual([11, 9, 8]);
  });
});
