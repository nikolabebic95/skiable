import type { StatusAdapter } from '../../scripts/lib/types.ts';
import { intermapsAdapter } from '../_shared/intermaps.ts';

// Source: the Intermaps feed (see _shared/intermaps.ts) behind the live map on portesdusoleil.com
// (https://winter.intermaps.com/portes_du_soleil). It covers all twelve villages, French and Swiss.
//
// The villages reuse each other's names (two Mélèzes, two Marmotte, two Tétras) and each number their own runs, and the
// feed doesn't say which village an item is in. So every item's id here is its feed id ("R_58710"), which never matches
// a piste number and gives matching.yaml one key per item.
//
// The feed also has leftovers that aren't drawn on the official map:
// - A second, stale copy of Saint-Jean-d'Aulps/Bellevaux. On 2026-12-25 it still had 14 runs and
//   lifts open at 17:20, when the official status page and the other copy had the whole village closed.
// - Repeats (with the same states) of five Les Gets runs and of the Follys lift.
const REPEATS = new Set(['R_59441', 'R_59442', 'R_59444', 'R_59445', 'R_59446', 'L_67353']);

function isLeftover(id: string): boolean {
  const n = Number(id.slice(2));
  return REPEATS.has(id) || (n >= 59469 && n <= 59513);
}

// "TD6 LAC-INTRETS" is the Lac-Intrets chairlift and "LA COMBE SUPERIEURE" the run La Combe (its lower part isn't listed).
const cleanTitle = (t: string) =>
  t.replace(/^\s*(?:TS[DF]?|TD|TK|TC|TLC|TPH)\d?\s+(?:(?:de la|du|des|de)\s+|de l')?/i, '').replace(/\s+SUPERIEURE\s*$/i, '');

const feed = intermapsAdapter({ runNumber: (_, it) => it.id, liftNumber: (_, it) => it.id, cleanTitle });

const adapter: StatusAdapter = {
  ...feed,
  parse: (raw, config) => feed.parse(raw, config).filter((it) => !isLeftover(it.source_id ?? '')),
};

export default adapter;
