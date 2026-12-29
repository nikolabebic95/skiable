// Resorts whose slope map is made by panoraama.com (Ylläs, Ruka, Pyhä-Luosto, Tahko, Himos, Saariselkä, Iso-Syöte; Levi's
// has other names for the same things). The map loads its data as JavaScript assignments like `var hs_9_ri_nimi='Kelo / Kelo';`:
//   base   every slope and lift, one numbered row each: the number on the map, _nimi name, _avoinna state,
//          _extra1/_extra2 opening and closing time, _extra3 a slope's colour
//   today  up to two more files, with today's checked hours of the lifts and of the slopes, and at some resorts their
//          states. They replace the ones in base.
// As on the map, an item whose opening time is empty or has an "x" is closed today, whatever its state says.
//
// The files are in huolto/ or rinnekartta/ next to the map; its page lists them as <script src>. Rows also hold bike
// trails, sledge tracks, car parks and restaurants, differently at each resort, so look through them all and `skip` those.
//
// The site answers 429 when all these resorts' files are asked for in one go, so every source has crawl_delay_seconds: 8.
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  Avoinna: { status: 'open' },
  Open: { status: 'open' },
  On: { status: 'open' },
  Suljettu: { status: 'closed' },
  Closed: { status: 'closed' },
  Avataan: { status: 'closed', basis: 'not open yet' },
  Seis: { status: 'closed', basis: 'temporarily closed' },
  Standby: { status: 'closed', basis: 'temporarily closed' },
  Wind: { status: 'closed', basis: 'closed because of wind' },
  Service: { status: 'closed', basis: 'closed for maintenance' },
};

/** What follows `<prefix>_<row>` in the variables with a row's number and name, and before `_avoinna` and the others. */
interface Columns {
  number: string;
  name: string;
  fields: string;
}

export interface PanoraamaRow {
  kind: ItemKind;
  /** The row in the file, which isn't the number on the map. */
  row: number;
  number: string;
  name: string;
  colour: string;
}

export interface PanoraamaMap {
  /** Source key of the file with all slopes and lifts. */
  base: string;
  /** Source keys of the files with today's hours, when the map has them. */
  today?: Partial<Record<ItemKind, string>>;
  /** What the variables start with, e.g. "hs". */
  prefix: string;
  /** "_ri" when a slope's variables are `hs_9_ri` (its number), `hs_9_ri_nimi`, …; Columns when they are less regular. */
  run: string | Columns;
  lift: string | Columns;
  sector?: string;
  /** Publish the lifts' numbers as source_id too. */
  liftNumbers?: boolean;
  /** Put before the numbers in source_id, for a resort with several maps that each start at 1. */
  idPrefix?: string;
  /** Put the number after a name that several slopes or lifts share: Himos has seven lifts called "Ankkurihissi" (T-bar). */
  numberRepeatedNames?: boolean;
  /** This map also closes what has no closing time. */
  needsClosingTime?: boolean;
  /** Rows that aren't slopes or lifts for skiers. */
  skip?(row: PanoraamaRow): boolean;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const columns = (c: string | Columns): Columns => (typeof c === 'string' ? { number: c, name: `${c}_nimi`, fields: c } : c);

/** The Finnish name without its notes: "Paten rinne (valaistu, lumetettu) / …" is lit and has snowmaking, as has "Helppo *";
 *  "Panorama /- Avaustavoite tammikuu" should open in January. */
const nameOf = (s: string) =>
  clean(s.split(/\s\//)[0].replace(/\([^)]*(?:valais|lumet|luonnonlum|hoitamaton)[^)]*\)|\*/g, ''));

function assignments(id: string, raw: RawResponses, key: string): Map<string, string> {
  if (!raw[key]) throw new Error(`${id}: missing "${key}" response`);
  return new Map([...raw[key].matchAll(/^[ \t]*(?:var )?(\w+)='(.*)';[ \t]*\r?$/gm)].map((m) => [m[1], m[2]]));
}

function mapItems(id: string, raw: RawResponses, map: PanoraamaMap): SourceItem[] {
  const base = assignments(id, raw, map.base);
  return (['run', 'lift'] as const).flatMap((kind) => {
    const todayKey = map.today?.[kind];
    const today = todayKey ? assignments(id, raw, todayKey) : new Map<string, string>();
    const { number: numberColumn, name: nameColumn, fields } = columns(map[kind]);
    const isRow = new RegExp(`^${escape(map.prefix)}_(\\d+)${escape(numberColumn)}$`);
    const items: { item: SourceItem; number: string }[] = [];
    for (const [variable, value] of base) {
      const row = isRow.exec(variable)?.[1];
      if (!row) continue;
      const read = (column: string) => clean(today.get(`${map.prefix}_${row}${column}`) ?? base.get(`${map.prefix}_${row}${column}`) ?? '');
      const get = (field: string) => read(`${fields}_${field}`);
      const number = clean(value);
      const name = nameOf(read(nameColumn));
      // "pois käytöstä" is out of use
      if (!/[\p{L}\p{N}]/u.test(name) || /pois käytöstä/.test(name)) continue;
      if (map.skip?.({ kind, row: Number(row), number, name, colour: get('extra3') })) continue;
      const [opens, closes, state] = [get('extra1'), get('extra2'), get('avoinna')];
      const notToday = !opens || /x/i.test(opens) || (map.needsClosingTime && !closes);
      const hours = parseTimeRange(`${opens}-${closes}`);
      items.push({
        number,
        item: {
          kind,
          ...(number && (kind === 'run' || map.liftNumbers) ? { source_id: `${map.idPrefix ?? ''}${number}` } : {}),
          source_name: name,
          ...(notToday ? { status: 'closed' as const } : (STATES[state] ?? { status: 'unknown' as const })),
          raw_status: notToday ? `${state}, no opening time today` : state,
          ...(map.sector ? { sector: map.sector } : {}),
          ...(hours ? { hours } : {}),
        },
      });
    }
    if (!items.some(({ item }) => item.status !== 'unknown')) throw new Error(`${id}: no ${kind}s with a state in "${map.base}"`);
    if (!map.numberRepeatedNames) return items.map(({ item }) => item);
    const names = items.map(({ item }) => item.source_name);
    return items.map(({ item, number }) =>
      names.filter((n) => n === item.source_name).length > 1 ? { ...item, source_name: clean(`${item.source_name} ${number}`) } : item,
    );
  });
}

/** "25.12.2026 08:54" or "28.12.26 18:04", when someone last saved the states. */
function savedAt(text: string | undefined): string | undefined {
  const m = /^(\d{2})\.(\d{2})\.(?:20)?(\d{2}) (\d{2}:\d{2})$/.exec(clean(text ?? ''));
  return m ? `20${m[3]}-${m[2]}-${m[1]}T${m[4]}` : undefined;
}

/** The adapter for a resort with one or more of these maps. */
export function panoraamaAdapter(id: string, maps: PanoraamaMap[]) {
  return {
    parse: (raw) => maps.flatMap((map) => mapItems(id, raw, map)),

    /** The map that was saved longest ago, so that one going quiet shows. */
    sourceChangedAt(raw) {
      const times = maps.map((map) => savedAt(assignments(id, raw, map.base).get('paivitysaika')));
      return times.includes(undefined) ? undefined : (times as string[]).sort()[0];
    },
  } satisfies StatusAdapter;
}
