// Zermatt and Breuil-Cervinia/Valtournenche are one ski area with an operator, and a source, on each side of the border.
// Either source can fail without taking the other side's status with it.
//
// Infosnow lists both sides, but its map often has no state for the Italian ones, so Italy comes from Cervino Ski Paradise.
// That one lists the Swiss side only in part. An item only ever comes from one of the two, so they never disagree.
//
// The Cervinia feed leaves out some Italian pistes (ITALY_FROM_INFOSNOW), and those come from Infosnow. Its list shows a
// piste without a state with the same closed icon as a closed one, so "closed" can also mean that Infosnow wasn't told;
// that's what its list shows visitors, and the Swiss side has it too. 3bis was seen open there, so open ones do show.
//
// https://cervinia-data.devtherocks.it/piste is what https://www.cervinia.it/impianti loads (a Lumiplan feed):
//   { all: [{ DATEINFO: "25/12/2026 16:42", ETATS: { SECTEUR: [{ "@attributes": { nom }, REMONTEE: […], PISTE: […] }] } }] }
//   where a lift or piste is { "@attributes": { nom: "16Bis Cielo Alto-Cervinia", etat: "F", type: "A", niveau: "R" } }
import type { ItemKind, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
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
  // On the map since 2026-12-28, but not in the list yet
  '1983594', // 7a Ventina Alto
  '1983595', // 1m Raine Blanche Media
  '1983596', // 1 Raine Blanche - Pistone
  '1983597', // 5a Plan Maison - Plan Torrette
]);

/** Italian pistes that the Cervinia feed doesn't have, by sector. Two more aren't on our map: 613753 Skicross and 614085
 *  30 Cretaz V - Plan Torrette. */
const ITALY_FROM_INFOSNOW: Record<string, string> = {
  '613734': 'Valtournenche', // 1b Trecar
  '613737': 'Valtournenche', // 3 Crot
  '613742': 'Valtournenche', // 8 Roisette
  '613743': 'Valtournenche', // 8a Becca d'Aran
  '613751': 'Valtournenche', // 15a Sigari
  '613752': 'Valtournenche', // 16 Gran Collet
  '614058': 'Breuil-Cervinia', // 3bis Falliniere
  '614061': 'Breuil-Cervinia', // 5bis Vallone 5
  '1979723': 'Breuil-Cervinia', // 5bis Vallone 5
  '614071': 'Breuil-Cervinia', // 9bis Morene del Furggen
  '614074': 'Breuil-Cervinia', // 12 Muro Europa
  '614079': 'Breuil-Cervinia', // 22 Cieloalto 2
  '614081': 'Breuil-Cervinia', // 24bis Variante Pancheron
  '614087': 'Breuil-Cervinia', // 35 Ventina - Colle Cime Bianche
  '614094': 'Breuil-Cervinia', // 59 Pista Nera del Cervino
  '614095': 'Breuil-Cervinia', // 62 Gran Roc
};

/** Names of the Swiss pistes, for when the list gives only their number. The numbers alone won't do: Italy uses many of them
 *  too, and two pistes with the same number and state would be taken for one. */
const NAMES: Record<string, string> = {
  '614116': 'Brunnjeschbord', // 4
  '614120': 'Eisfluh', // 5
  '614118': 'Easy run', // 6
  '997936': 'Easy run', // 6
  '614115': 'Standard', // 7
  '614113': 'Obere National', // 8
  '614117': 'Tuftern', // 9
  '614128': 'Schneehuhn', // 12
  '614129': 'Downhill', // 13
  '614122': 'Kumme', // 14
  '614121': 'Chamois', // 16
  '614126': 'Marmotte', // 17
  '614124': 'Arbzug', // 18
  '614004': 'Berter', // 25
  '613993': 'Grünsee', // 26
  '613992': 'Balmbrunnen', // 27
  '613990': 'White Hare', // 28
  '613987': 'Grieschumme', // 32
  '613986': 'Triftji', // 33
  '613996': 'Gifthittli', // 35
  '613994': 'Gornergrat', // 36
  '613995': 'Riffelhorn', // 37
  '613997': 'Rotenboden', // 38
  '614000': 'Riffelalp', // 39
  '613999': 'Riffelboden', // 40
  '614001': 'Landtunnel', // 41
  '614002': 'Schweigmatten', // 42
  '614005': 'Hohtälli', // 44
  '613998': 'Iglupiste', // 45
  '614155': 'Bielti', // 49
  '614157': 'Blatten', // 50
  '614153': 'Weisse Perle', // 51
  '614154': 'Stafelalp', // 52
  '614162': 'Oberer Tiefbach', // 53
  '614161': 'Hörnli', // 54
  '614163': 'Hirli', // 55
  '614176': 'Kuhbodmen', // 56
  '614149': 'Aroleid', // 57
  '614150': 'Hermetje', // 58
  '614151': 'Tiefbach', // 59
  '614152': 'Momatt', // 60
  '614174': 'Skiweg', // 61
  '614156': 'Furgg - Furi', // 62
  '614160': 'Sandiger Boden', // 63
  '614158': 'Garten', // 64
  '614182': 'Rennstrecke/Skimovie', // 65
  '614177': 'Theodulsee', // 66
  '614159': 'Garten Buckelpiste', // 67
  '614178': 'Tumigu', // 68
  '614166': 'Matterhorn', // 69
  '614167': 'Schusspiste', // 70
  '614165': 'Theodulgletscher', // 71
  '614164': 'Furggsattel', // 72
  '614173': 'Gandegg', // 73
  '614171': 'Testa Grigia', // 80
  '614170': 'Fiererpiste', // 81
  '614181': 'Ventina Glacier', // 84
  '614175': 'Verbindungspiste', // 87
  '614172': 'Testa II', // 88
  '996216': 'Rotweng unten', // 11
  '613991': 'Kelle', // 29
  '614006': 'Kelle Schwarz', // 29
  '614114': 'Untere National', // 1
  '614123': 'Tufternkumme', // 15
  '614125': 'Fluhalp', // 19
  '614127': 'Rotweng oben', // 11
  '614130': 'Ried', // 2
  '614132': 'Riedweg', // 2a
  '1018327': 'Weisse Perle Zufahrt Hirli', // 51
  '1980588': 'Moräne Umfahrung', // 19a
  '613988': 'Platte', // 31
  '613989': 'Mittelritz', // 30
  '614003': 'Moos', // 43
  '1242242': 'Matterhorn Glacier Paradise', // 85A
  '614168': 'Matterhorn Glacier Paradise', // 85.1
  '614169': 'Plateau Rosa', // 83
  '614131': 'Howette', // 3
  '614119': 'Paradise', // 10
  '1086329': 'Tufternkumme', // 15b
};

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

function infosnow(list: string): SourceItem[] {
  const named = listItems(list).map((i) => (i.id in NAMES && /^(\d+[a-z]?(\.\d)?)?$/i.test(i.name) ? { ...i, number: i.number ?? i.name, name: NAMES[i.id] } : i));
  return sourceItems(named, {
    key: 'id',
    skip: (i) => ITALY.has(i.id) && !(i.id in ITALY_FROM_INFOSNOW),
    sector: (i) => ITALY_FROM_INFOSNOW[i.id] ?? 'Zermatt',
  });
}

export default {
  undatedPart: 'the Swiss side',
  sourceChangedAt(raw, config) {
    if (!raw.cervinia) return undefined;
    const [, day, month, year, time] = /^(\d+)\/(\d+)\/(\d+) (\d+:\d+)/.exec(readFeed(raw, config.id).DATEINFO ?? '') ?? [];
    return time && `${year}-${month}-${day}T${time}`;
  },
  parse(raw, config: ResortConfig, failed?: (sourceKey: string, why: string) => void) {
    const sides: SourceItem[] = [];
    const errors: string[] = [];
    const read = (key: string, side: (response: string) => SourceItem[], kinds?: ItemKind[]) => {
      if (!raw[key]) return;
      try {
        sides.push(...checkItems(config.id, key, side(raw[key]), kinds).map((i) => ({ ...i, source_key: key })));
      } catch (e) {
        errors.push((e as Error).message);
        failed?.(key, (e as Error).message);
      }
    };
    read('lifts', infosnow, ['lift']);
    read('slopes', infosnow, ['run']);
    read('cervinia', () => cervinia(raw, config.id));
    if (!sides.length) throw new Error(errors.join('; ') || `${config.id}: no source answered`);
    return sides;
  },
} satisfies StatusAdapter;
