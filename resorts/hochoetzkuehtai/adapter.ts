import type { ItemKind } from '../../scripts/lib/types.ts';
import { fieldNumber, intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) of both mountains, which number their pistes separately: there
// is a piste 1 at Hochoetz and one at Kühtai, so repeated numbers carry their feed id ("1 R_70191") and matching.yaml
// says which is which. Numbers come from the number field only: Kühtai's ski routes "1 Gaiskogel" and "2 Hohe Mut" have
// none, and aren't pistes 1 and 2.
//
// Sector: the feed has none, so it is derived. Hochoetz titles its runs "Piste Nr 4 - ...", "Nr. 16" or "Skiroute 3",
// Kühtai by area name; only the Hochoetz lifts are numbered.

const HOCHOETZ_RUN = /^(piste nr|nr\.|skiroute)/i;

function sector(kind: ItemKind, number: string | undefined, title: string): string {
  return (kind === 'run' ? HOCHOETZ_RUN.test(title) : !!number) ? 'Hochoetz' : 'Kühtai';
}

export default intermapsAdapter({
  runNumber: (_title, it) => fieldNumber(it) || undefined,
  liftNumber: (_title, it) => fieldNumber(it) || undefined,
  sector,
  splitRepeats: true,
});
