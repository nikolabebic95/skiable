import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the data files of the slope map on https://ski.yllas.fi/rinteet-ja-hissit/rinnekartta/, made by panoraama.com.
// Each side of the fell has three, all JavaScript assignments like `var ys_9_nimi='Jokeririnne 2 (valaistu)';`:
//   *_scripti                every slope (ys_9) and lift (ys_9_hi): number, _nimi name, _avoinna state, _extra1/_extra2
//                            opening and closing time, _extra3 a slope's colour
//   *_hi_paivan_tarkistettu  today's checked lift hours, which replace the ones above
//   *_ri_paivan_tarkistettu  the same for the slopes
// As on the map, an item whose checked opening time is empty or has an "x" is closed today, whatever its state says.
//
// Left out: rows without a name, the lift that is "pois käytöstä" (out of use), the summer bike trails, the Snow-Kart
// tracks (colour "ora"; sledges, not skis) and the skinning routes (colour "R"; uphill).

const SIDES = [
  // From row 35 on, the map draws the slopes of this file as bike trails.
  { file: 'isoyllas', prefix: 'iy', name: 'Ylläsjärvi', firstBikeTrail: 35 },
  { file: 'yllasski', prefix: 'ys', name: 'Äkäslompolo', firstBikeTrail: Infinity },
];
const NOT_FOR_SKIING_DOWN = new Set(['ora', 'R']);
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  Avoinna: { status: 'open' },
  Suljettu: { status: 'closed' },
  Seis: { status: 'closed', basis: 'temporarily closed' },
  Wind: { status: 'closed', basis: 'closed because of wind' },
  Service: { status: 'closed', basis: 'closed for maintenance' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The Finnish name without its notes: "Paten rinne (valaistu, lumetettu)" is lit and has snowmaking. */
const nameOf = (s: string) =>
  clean(s.split(' / ')[0].replace(/\([^)]*(?:valais|lumet|luonnonlumi|hoitamaton)[^)]*\)/g, ''));

function assignments(raw: RawResponses, key: string): Map<string, string> {
  if (!raw[key]) throw new Error(`yllas: missing "${key}" response`);
  return new Map([...raw[key].matchAll(/^[ \t]*(?:var )?(\w+)='(.*)';[ \t]*\r?$/gm)].map((m) => [m[1], m[2]]));
}

function parse(raw: RawResponses): SourceItem[] {
  const items: SourceItem[] = [];
  for (const { file, prefix, name: sector, firstBikeTrail } of SIDES) {
    const base = assignments(raw, `${file}_scripti`);
    for (const [kind, suffix, key] of [['run', '', `${file}_ri`], ['lift', '_hi', `${file}_hi`]] as [ItemKind, string, string][]) {
      const today = assignments(raw, key);
      const before = items.length;
      for (const [id, number] of base) {
        const row = new RegExp(`^${prefix}_(\\d+)${suffix}$`).exec(id)?.[1];
        const get = (field: string) => clean(today.get(`${id}_${field}`) ?? base.get(`${id}_${field}`) ?? '');
        const name = nameOf(get('nimi'));
        if (!row || !/\w/.test(name) || /pois käytöstä/.test(name)) continue;
        if (kind === 'run' && (Number(row) >= firstBikeTrail || NOT_FOR_SKIING_DOWN.has(get('extra3')))) continue;
        const opens = get('extra1');
        const state = get('avoinna');
        const notToday = !opens || /x/i.test(opens);
        const hours = parseTimeRange(`${opens}-${get('extra2')}`);
        items.push({
          kind,
          ...(kind === 'run' ? { source_id: clean(number) } : {}),
          source_name: name,
          ...(notToday ? { status: 'closed' as const } : (STATES[state] ?? { status: 'unknown' as const })),
          raw_status: notToday ? `${state}, no opening time today` : state,
          sector,
          ...(hours ? { hours } : {}),
        });
      }
      if (!items.slice(before).some((i) => i.status !== 'unknown')) throw new Error(`yllas: no ${kind}s with a state in "${file}_scripti"`);
    }
  }
  return mergeSides(items);
}

/** Both sides list the slopes that connect them, under the same number. Lifts have separate numbers, but both sides have
 *  one called Perhe. */
function mergeSides(items: SourceItem[]): SourceItem[] {
  const out: SourceItem[] = [];
  for (const item of items) {
    const other = out.find((o) => o.kind === item.kind && (item.source_id ? o.source_id === item.source_id : o.source_name === item.source_name));
    if (!other) out.push(item);
    else if (item.kind === 'lift') {
      out.push({ ...item, source_name: `${item.source_name} (${item.sector})` });
      other.source_name += ` (${other.sector})`;
    } else if (other.status !== item.status) {
      Object.assign(other, { status: 'unknown', basis: 'the two sides report it differently', raw_status: `${other.raw_status} / ${item.raw_status}` });
    }
  }
  return out;
}

const adapter: StatusAdapter = {
  parse,

  /** "25.12.2026 08:54", when someone last saved the states of a side. The older side, so that one going quiet shows. */
  sourceChangedAt(raw) {
    const times = SIDES.map(({ file }) => {
      const m = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}:\d{2})$/.exec(assignments(raw, `${file}_scripti`).get('paivitysaika') ?? '');
      return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}` : undefined;
    });
    return times.includes(undefined) ? undefined : (times as string[]).sort()[0];
  },
};

export default adapter;
