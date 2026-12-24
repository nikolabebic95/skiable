import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import type { RunConvention } from '../../scripts/lib/types.ts';
import { conventionsOf, difficultyName, difficultyRows, withConvention } from './difficulty.ts';
import { dashedRun, doubleBlackRun, RUN_COLOURS } from './mapstyle.ts';
import type { SkiCollection, SkiProps } from './status-core.ts';

const runs = (...props: Partial<SkiProps>[]): SkiCollection => ({
  type: 'FeatureCollection',
  features: props.map((p) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: [] }, properties: { osm: [], ...p } })),
});

describe('withConvention', () => {
  it("takes the resort's override, then the run's own convention, then Europe for older extracts", () => {
    const fc = runs({ difficultyConvention: 'north_america' }, {});
    const conv = (c: SkiCollection) => c.features.map((f) => f.properties.conv);
    expect(conv(withConvention(fc))).toEqual(['north_america', 'europe']);
    expect(conv(withConvention(fc, 'japan'))).toEqual(['japan', 'japan']);
  });

  it('lists each convention on the map once', () => {
    expect(conventionsOf([withConvention(runs({ difficultyConvention: 'north_america' }, {})), withConvention(runs({}))])).toEqual(['europe', 'north_america']);
  });
});

describe('difficulty names', () => {
  it('uses the words of each region', () => {
    const names = (d: string) => (['europe', 'north_america', 'japan'] as const).map((c) => difficultyName(d, c));
    expect(names('easy')).toEqual(['Blue run', 'Green circle', 'Green run']);
    expect(names('intermediate')).toEqual(['Red run', 'Blue square', 'Red run']);
    expect(names('expert')).toEqual(['Black run', 'Double black diamond', 'Black run']);
    expect(difficultyName(undefined, 'europe')).toBe('Run with no difficulty given');
  });

  it('gives the legend one row per marker, in the colour of the map', () => {
    expect(difficultyRows('north_america')).toEqual([
      { colour: RUN_COLOURS.green, text: 'Green circle: novice / easy', doubleBlack: false },
      { colour: RUN_COLOURS.blue, text: 'Blue square: intermediate', doubleBlack: false },
      { colour: RUN_COLOURS.black, text: 'Black diamond: advanced', doubleBlack: false },
      { colour: RUN_COLOURS.black, text: 'Double black diamond: expert', doubleBlack: true },
    ]);
    expect(difficultyRows('europe').at(-1)).toEqual({ colour: RUN_COLOURS.black, text: 'Black run: advanced / expert', doubleBlack: false });
  });
});

describe('run markings', () => {
  const matches = (filter: unknown, properties: Partial<SkiProps>) =>
    featureFilter(filter as never, 'layers[0].filter').filter({ zoom: 14 }, { type: 2, properties } as never);
  const inEach = (filter: unknown, properties: Partial<SkiProps>) =>
    (['europe', 'north_america', 'japan'] as RunConvention[]).map((conv) => matches(filter, { ...properties, conv }));

  it('dashes ungroomed and gladed runs everywhere but North America, and freeride everywhere', () => {
    expect(inEach(dashedRun, { difficulty: 'advanced', grooming: 'backcountry' })).toEqual([true, false, true]);
    expect(inEach(dashedRun, { difficulty: 'advanced', gladed: true })).toEqual([true, false, true]);
    expect(inEach(dashedRun, { difficulty: 'freeride' })).toEqual([true, true, true]);
    expect(inEach(dashedRun, { difficulty: 'easy', grooming: 'classic' })).toEqual([false, false, false]);
  });

  it('puts double diamonds only on expert runs in North America', () => {
    expect(inEach(doubleBlackRun, { difficulty: 'expert' })).toEqual([false, true, false]);
    expect(inEach(doubleBlackRun, { difficulty: 'advanced' })).toEqual([false, false, false]);
  });
});
