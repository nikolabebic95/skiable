// Zermatt and Breuil-Cervinia/Valtournenche are one ski area with an operator, and a source, on each side of the border.
// Either source can fail without taking the other side's status with it.
//
// Infosnow lists both sides, but its map often has no state for the Italian ones, so Italy comes from Cervino Ski Paradise.
// That one lists the Swiss side only in part. Each source is used for its own side only, so the two never disagree.
//
// https://cervinia-data.devtherocks.it/piste is what https://www.cervinia.it/impianti loads (a Lumiplan feed):
//   { all: [{ DATEINFO: "25/12/2026 16:42", ETATS: { SECTEUR: [{ "@attributes": { nom }, REMONTEE: […], PISTE: […] }] } }] }
//   where a lift or piste is { "@attributes": { nom: "16Bis Cielo Alto-Cervinia", etat: "F", type: "A", niveau: "R" } }
import type { ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { checkItems, listItems, sourceItems } from '../_shared/infosnow.ts';

const ITALY = new Set([
  // Lifts
  ...'613727 613728 613729 613730 613731 613732 614041 614042 614043 614044 614045 614046 614047 614048 614049 614050 614051 614052 614053'.split(' '),
  // Pistes: Valtournenche, then Cervinia
  ...Array.from({ length: 21 }, (_, i) => String(613733 + i)),
  ...Array.from({ length: 42 }, (_, i) => String(614054 + i)),
  '1570264', // 34 Raccordo Cielalto-Bardoney
  '1979723', // 5bis Vallone 5
  '1981816', // 6a Testa-Bontadini
]);

/** Chamois and Torgnon are ski areas of their own on the same pass. The Zermatt sector is the Swiss side. */
const ITALIAN_SECTORS = /^(cervinia|valtournenche)/i;

const STATES: Record<string, ItemStatus> = { O: 'open', F: 'closed' };

interface Entry {
  '@attributes': { nom: string; etat?: string; type?: string };
}
interface Sector {
  '@attributes': { nom: string };
  REMONTEE?: Entry | Entry[];
  PISTE?: Entry | Entry[];
}
interface Feed {
  all?: { DATEINFO?: string; ETATS?: { SECTEUR?: Sector | Sector[] } }[];
}

/** Snow parks (S) and walking paths (SN) are listed as pistes, and each area as a cable car of its own name. */
const NOT_PISTES = new Set(['S', 'SN']);

const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readFeed(raw: RawResponses, id: string) {
  let feed: Feed;
  try {
    feed = JSON.parse(raw.cervinia) as Feed;
  } catch {
    throw new Error(`${id}: the Cervinia feed is not JSON`);
  }
  const region = feed.all?.[0];
  if (!region?.ETATS) throw new Error(`${id}: unexpected Cervinia feed`);
  return region;
}

function cervinia(raw: RawResponses, id: string): SourceItem[] {
  return list(readFeed(raw, id).ETATS!.SECTEUR)
    .filter((s) => ITALIAN_SECTORS.test(clean(s['@attributes'].nom)))
    .flatMap((s) => {
      const area = clean(s['@attributes'].nom);
      const sector = /^valt/i.test(area) ? 'Valtournenche' : 'Breuil-Cervinia';
      return (['REMONTEE', 'PISTE'] as const).flatMap((k) =>
        list(s[k]).filter(({ '@attributes': a }) => !NOT_PISTES.has(a.type ?? '') && clean(a.nom) !== area.split(' ')[0]).map(({ '@attributes': a }): SourceItem => ({
          kind: k === 'PISTE' ? 'run' : 'lift',
          source_name: clean(a.nom),
          status: STATES[a.etat ?? ''] ?? 'unknown',
          raw_status: a.etat,
          sector,
        })),
      );
    });
}

function zermatt(raw: RawResponses): SourceItem[] {
  return [raw.lifts, raw.slopes].flatMap((l) => sourceItems(listItems(l ?? ''), { key: 'id', skip: (i) => ITALY.has(i.id), sector: () => 'Zermatt' }));
}

export default {
  undatedPart: 'the Swiss side',
  sourceChangedAt(raw, config) {
    if (!raw.cervinia) return undefined;
    const [, day, month, year, time] = /^(\d+)\/(\d+)\/(\d+) (\d+:\d+)/.exec(readFeed(raw, config.id).DATEINFO ?? '') ?? [];
    return time && `${year}-${month}-${day}T${time}`;
  },
  parse(raw, config: ResortConfig) {
    const sides: SourceItem[] = [];
    const errors: string[] = [];
    const read = (side: () => SourceItem[]) => {
      try {
        sides.push(...side());
      } catch (e) {
        errors.push((e as Error).message);
      }
    };
    if (raw.lifts) read(() => checkItems(config.id, 'lifts', zermatt({ lifts: raw.lifts }), ['lift']));
    if (raw.slopes) read(() => checkItems(config.id, 'slopes', zermatt({ slopes: raw.slopes }), ['run']));
    if (raw.cervinia) read(() => checkItems(config.id, 'cervinia', cervinia(raw, config.id)));
    if (!sides.length) throw new Error(errors.join('; ') || `${config.id}: no source answered`);
    for (const e of errors) console.warn(`${e}; showing the rest without it`);
    return sides;
  },
} satisfies StatusAdapter;
