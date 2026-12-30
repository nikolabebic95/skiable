import { describe, expect, it } from 'vitest';
import { inPart } from './extract-map.ts';

describe('inPart', () => {
  const west: [number, number, number, number] = [11, 47, 11.5, 48];
  const east: [number, number, number, number] = [11.5, 47, 12, 48];

  it('gives a line across the border to only one part, by its middle', () => {
    const line = [[11.3, 47.5], [11.6, 47.5]];
    expect([inPart(line, west), inPart(line, east)]).toEqual([true, false]);
  });

  it('reads areas and takes everything when there is no part', () => {
    const area = [[[11.6, 47.4], [11.8, 47.4], [11.8, 47.6], [11.6, 47.4]]];
    expect([inPart(area, west), inPart(area, east), inPart(area, undefined)]).toEqual([false, true, true]);
  });
});
