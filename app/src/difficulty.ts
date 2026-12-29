// What a run's difficulty is called where it is: OpenStreetMap's words (novice ... expert) are the same worldwide,
// but the markers skiers see on the mountain aren't. Colours per convention are in mapstyle.ts.
import { RUN_CONVENTIONS, type RunConvention } from '../../scripts/lib/types.ts';
import { difficultyColours, RUN_COLOURS } from './mapstyle.ts';
import type { SkiCollection } from './status-core.ts';

/** Where each convention applies, as OpenSkiData assigns them. */
export const CONVENTION_REGIONS: Record<RunConvention, string> = {
  europe: 'Europe',
  north_america: 'North America, Australia, New Zealand and most of Asia',
  japan: 'Japan',
};

/**
 * Sets `conv` on each run: the resort's override, else the convention OpenSkiData gives the run. Extracts made
 * before that was kept have only European resorts.
 */
export function withConvention(runs: SkiCollection, override?: RunConvention): SkiCollection {
  return {
    ...runs,
    features: runs.features.map((f) => ({ ...f, properties: { ...f.properties, conv: override ?? f.properties.difficultyConvention ?? 'europe' } })),
  };
}

/** The distinct conventions of runs that went through withConvention. */
export function conventionsOf(collections: SkiCollection[]): RunConvention[] {
  const found = new Set(collections.flatMap((c) => c.features.map((f) => f.properties.conv)));
  return RUN_CONVENTIONS.filter((c) => found.has(c));
}

const NAMES: Record<RunConvention, Record<string, string>> = {
  europe: { novice: 'Green run', easy: 'Blue run', intermediate: 'Red run', advanced: 'Black run', expert: 'Black run' },
  north_america: { novice: 'Green circle', easy: 'Green circle', intermediate: 'Blue square', advanced: 'Black diamond', expert: 'Double black diamond' },
  japan: { novice: 'Green run', easy: 'Green run', intermediate: 'Red run', advanced: 'Black run', expert: 'Black run' },
};

/** The local name of a run's difficulty ("Red run", "Double black diamond"). */
export function difficultyName(difficulty: unknown, convention: RunConvention): string {
  if (difficulty === 'freeride') return 'Freeride';
  if (difficulty === 'extreme') return 'Extreme';
  return NAMES[convention][String(difficulty)] ?? 'Run with no difficulty given';
}

export const EASIEST_FIRST = ['novice', 'easy', 'intermediate', 'advanced', 'expert'];

export interface DifficultyRow {
  colour: string;
  text: string;
  /** Marked with two black diamonds on the map. */
  doubleBlack: boolean;
}

/** One legend row per marker of a convention, easiest first ("Green circle: novice / easy"). */
export function difficultyRows(convention: RunConvention): DifficultyRow[] {
  const colours = difficultyColours(convention);
  const byName = new Map<string, string[]>();
  for (const d of EASIEST_FIRST) {
    const name = NAMES[convention][d];
    byName.set(name, [...(byName.get(name) ?? []), d]);
  }
  return [...byName].map(([name, ds]) => ({
    colour: colours[ds[0]] ?? RUN_COLOURS.grey,
    text: `${name}: ${ds.join(' / ')}`,
    doubleBlack: convention === 'north_america' && ds.includes('expert'),
  }));
}
