import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { mtnPowderAdapter } from '../_shared/mtnpowder.ts';

const ELLEN = 'Mt. Ellen';
const LINCOLN = 'Lincoln Peak';

const MOUNTAIN: Record<string, string> = {
  'Mt. Ellen': ELLEN,
  'Inverness Peak': ELLEN,
  'Lincoln Peak': LINCOLN,
  'Gadd Peak': LINCOLN,
  'Castlerock Peak': LINCOLN,
  'North Lynx Peak': LINCOLN,
};

// The feed puts the glades of both mountains in one area, "Wooded Areas". These are placed by where the map has them;
// the ones it doesn't have keep just the area.
const GLADES: Record<string, string[]> = {
  [ELLEN]: [
    'Brambles Woods', 'Bravinator Woods', 'Bravo Woods', "Ellen's Woods", 'Exterminator Woods', 'Graduation Woods',
    'Moose Run Woods', 'Semi Tough Woods', 'Tumbler Woods', "Walt's Woods", 'Way Back Woods',
  ],
  [LINCOLN]: [
    'Christmas Tree Woods', 'Deeper Sleeper', 'Eden', "Egan's Woods", "Gangstas' Grotto", "Lew's Line",
    'Race Course Woods', 'Sap Line', "Stein's Woods",
  ],
};

function sectorOf({ source_name, sector }: SourceItem): string | undefined {
  const mountain = MOUNTAIN[sector ?? ''] ?? Object.keys(GLADES).find((m) => GLADES[m].includes(source_name));
  return mountain && mountain !== sector ? `${mountain} · ${sector}` : sector;
}

const base = mtnPowderAdapter();

export default {
  ...base,
  parse: (raw, config) => base.parse(raw, config).map((i) => ({ ...i, sector: sectorOf(i) })),
} satisfies StatusAdapter;
