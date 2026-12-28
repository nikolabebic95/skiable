// Infosnow maps (https://www.infosnow.ch/~apgmontagne/?id=<map>&tab=map-…), which many Swiss resorts show on their site.
// The page is 1 to 14 MB, nearly all of it the drawing. The items come before it, in the script for the tooltips:
//   … e.target.id=="651") ){…tipId="62";showTip="Chamanna";showTip+=" &nbsp;&bull;&nbsp;&nbsp;31";showTipIco="14";showTipState="4";showTipStateTxt="ausser Betrieb";}
// so the sources set `stop_at: <svg` and read only the first 3 to 45 KB (gzipped). 651 is the item's id on the map, 31 its
// piste number (or a lift's letter), 14 its symbol. The page also says when it last changed
// ("Letzte Änderung"), but only at the very end. Its Last-Modified header is that same time (checked on all eight maps on
// 2026-12-25), and comes before the page.
//
// Some maps, like Zermatt's, also have lists of their lifts and pistes (…&type=ajax-raw&tab=map-…/lifts and …/slopes).
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { normalizeRef } from '../../scripts/lib/match.ts';

/** The symbols of lifts and runs. Everything else on a map is something other than a run or lift: hiking (12, 26), sledging
 *  (11, 22), cross-country (28, 29), ski touring (216), snow parks and fun slopes (19, 21, 30, 75, 162), timed and race
 *  slopes (23, 68), children's areas (24), restaurants, parking, stations, webcams, … */
export const KINDS: Record<string, ItemKind> = {
  1: 'lift', // small drag lift
  2: 'lift', // T-bar or platter
  3: 'lift', // chairlift
  4: 'lift',
  5: 'lift',
  6: 'lift',
  7: 'lift',
  8: 'lift', // funicular
  9: 'lift', // gondola
  10: 'lift', // cable car
  39: 'lift', // funitel
  41: 'lift', // gondola
  51: 'lift', // inclined lift
  55: 'lift', // chairs and gondolas on one rope
  57: 'lift', // rack railway
  58: 'lift', // magic carpet
  122: 'lift', // chairs and gondolas on one rope
  281: 'lift', // tricable gondola
  13: 'run', // blue
  14: 'run', // red
  15: 'run', // black
  16: 'run', // yellow: ski route
  17: 'run', // green
  18: 'run', // glacier piste
};

/** Anything not listed is unknown. */
const STATES: Record<string, ItemStatus> = {
  offen: 'open',
  geschlossen: 'closed',
  'ausser Betrieb': 'closed',
  // Being prepared: not open now. In the evening some resorts set everything they plan to open the next day to this.
  'in Vorbereitung': 'closed',
  'geschlossen Lawinengefahr': 'closed',
  'geschlossen betriebl.': 'closed',
  'geschlossen atmosph.': 'closed',
  'geschlossen Sturm/Sicht': 'closed',
};

export interface InfosnowItem {
  /** Id on the map. */
  id: string;
  name: string;
  /** Piste number, or a lift's letter or number. */
  number?: string;
  symbol: string;
  /** The state's text; missing for an item the map shows without one. */
  state?: string;
}

export interface InfosnowOptions {
  /** What identifies an item: its number (the default), which also finds it on our map, or its id on Infosnow's map, for
   *  a map whose numbers repeat or aren't the ones on our map. With 'id' the piste number becomes part of the name.
   *  By number, items that share a name and have no number get `id-<id>`. */
  key?: 'number' | 'id';
  /** Leaves an item out. Say why where it's used. */
  skip?: (item: InfosnowItem) => boolean;
  /** Other symbols that are runs on this map. */
  runSymbols?: string[];
  /** Names the area an item belongs to. */
  sector?: (item: InfosnowItem) => string | undefined;
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ', ndash: '–', bull: '•' };
const MARKS: Record<string, string> = { uml: '\u0308', acute: '\u0301', grave: '\u0300', circ: '\u0302', cedil: '\u0327', tilde: '\u0303' };

function clean(s: string): string {
  return s
    .replace(/\\(.)/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z])(uml|acute|grave|circ|cedil|tilde);/gi, (_, c, mark) => (c + MARKS[mark]).normalize('NFC'))
    .replace(/&([a-z]+);/g, (all, name) => ENTITIES[name] ?? all)
    .replace(/<[^>]*>|\u00ad/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const TIP =
  /e\.target\.id=="([^"]+)"\) ?\)\{(?:(?!e\.target\.id==)[^])*?showTip="((?:[^"\\]|\\.)*)";((?:showTip\+="(?:[^"\\]|\\.)*";)*)showTipIco="(\d+)";(?:showTipState="[^"]*";showTipStateTxt="([^"]*)";)?/g;

/** The items in a map page's tooltip script. */
export function mapItems(page: string): InfosnowItem[] {
  return [...page.matchAll(TIP)].map(([, id, name, more, symbol, state]) => {
    const number = clean(more.replace(/showTip\+="|";/g, '')).replace(/^•\s*/, '');
    return { id, name: clean(name), ...(number ? { number } : {}), symbol, ...(state ? { state: clean(state) } : {}) };
  });
}

/** The items in a …/lifts or …/slopes list. */
export function listItems(list: string): InfosnowItem[] {
  // The list is HTML in strings in a script.
  const cards = list.replace(/\\'/g, "'").split('<div class="panorama-card">').slice(1);
  return cards.flatMap((card) => {
    const id = /[?&]e=(\d+)/.exec(card)?.[1];
    const symbol = /\/(\d+)\.svg/.exec(card)?.[1];
    // An open item's title has a tag in it: 6 <span …>&bull;</span>Easy run.
    const title = /class="panorama-card__title"(?:[^>]|(?<==)>)*>([^]*?)<\/(?:button|div)>/.exec(card)?.[1];
    if (!id || !symbol || title === undefined) return [];
    const [, number, name] = /^(?:(\S+) • ?)?(.*)$/.exec(clean(title))!;
    const state = clean(/aria-label="([^"]*)" title=/.exec(card)?.[1] ?? '') || (card.includes('panorama-card__icon--closed') ? 'geschlossen' : '');
    return [{ id, name, ...(number ? { number } : {}), symbol, ...(state ? { state } : {}) }];
  });
}

/** Turns a map's items into runs and lifts. */
export function sourceItems(all: InfosnowItem[], options: InfosnowOptions = {}): SourceItem[] {
  const { key = 'number', skip, runSymbols = [], sector } = options;
  const kindOf = (i: InfosnowItem) => (runSymbols.includes(i.symbol) ? 'run' : KINDS[i.symbol]);
  // Some items are on the map twice. Pistes of different colours can share a name.
  const seen = new Set<string>();
  const items = all.filter((i) => {
    const k = [kindOf(i), i.number, i.name, i.state, i.symbol].join('|');
    return kindOf(i) && !skip?.(i) && !seen.has(k) && seen.add(k);
  });

  const refOf = (i: InfosnowItem) => `${kindOf(i)}:${normalizeRef(i.number)}`;
  const idOf = (i: InfosnowItem) => (key === 'id' ? i.id : refOf(i));
  const nameOf = (i: InfosnowItem) => `${kindOf(i)}:${i.name}`;
  const uses = new Map<string, number>();
  const names = new Map<string, number>();
  for (const i of items) {
    uses.set(idOf(i), (uses.get(idOf(i)) ?? 0) + 1);
    names.set(nameOf(i), (names.get(nameOf(i)) ?? 0) + 1);
  }

  return items.map((i): SourceItem => {
    const kind = kindOf(i);
    const s = sector?.(i);
    // A number two items share would find the wrong one's run. Pistes drawn as one share an id.
    const own = key === 'number' && !i.number && names.get(nameOf(i))! > 1 ? `id-${i.id}` : undefined;
    const id = own ?? (uses.get(idOf(i)) === 1 ? (key === 'id' ? i.id : i.number) : undefined);
    return {
      kind,
      source_name: key === 'id' && kind === 'run' && i.number ? `${i.number} ${i.name}` : i.name,
      ...(id ? { source_id: id } : {}),
      status: STATES[i.state ?? ''] ?? 'unknown',
      ...(i.state ? { raw_status: i.state } : {}),
      ...(s ? { sector: s } : {}),
    };
  });
}

/** Throws when a response has no lifts or no runs with a state: the page changed, or the map is a summer one. */
export function checkItems(resortId: string, key: string, items: SourceItem[], kinds: ItemKind[] = ['lift', 'run']): SourceItem[] {
  for (const kind of kinds) {
    if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`${resortId}: no ${kind}s with a state in the "${key}" response`);
  }
  return items;
}

/** The adapter for a resort whose sources are Infosnow map pages, by default one with the key `infosnow`. */
export function infosnowAdapter(maps: Record<string, InfosnowOptions> = { infosnow: {} }) {
  return {
    parse(raw: RawResponses, config) {
      return Object.entries(maps).flatMap(([key, options]) => {
        if (!raw[key]) throw new Error(`${config.id}: missing "${key}" response`);
        return checkItems(config.id, key, sourceItems(mapItems(raw[key]), options));
      });
    },
    // The oldest of the maps, as each can freeze on its own.
    sourceChangedAt(_raw, _config, lastModified = {}) {
      const times = Object.keys(maps).map((key) => lastModified[key]);
      return times.every((t) => t !== undefined) ? times.map((t) => new Date(t).toISOString()).sort()[0] : undefined;
    },
  } satisfies StatusAdapter;
}
