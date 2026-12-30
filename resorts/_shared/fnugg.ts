// Fnugg (https://fnugg.no), which lists nearly every ski resort in Norway. One request to its open API covers them all
// (https://fnugg.no/artikler/api/). It must be credited, so each resort's source is named "fnugg.no" and links to the
// resort's page there.
//   {"hits":{"hits":[{"_source":{"id":13,"name":"Kvitfjell","resort_open":true,"resort_open_override":true,
//     "resort_opening_date":"2026-11-13T00:00:00Z","resort_closing_date":"2027-04-18T00:00:00Z",
//     "opening_hours":{"monday":{"from":"09:30","to":"15:30","closed":false}, …,
//       "exception_days":[{"date":"2026-12-24T00:00:00.000000Z","from":"09:30","to":"13:00","closed":false}]},
//     "lifts":{"list":[{"name":"A. Olympic Express","status":"1"}, …]},
//     "slopes":{"list":[{"name":"1a. Øvre Olympiabakke","status":"0"}, …]}}}, …]}}
// The states are "1" (open) and "0" (closed). They stay as they were when the resort closes for the day, the week or the
// season, so what the resort says about those comes first.
//
// There are no ids. A number or letter in front of a name becomes the item's source_id, unless two items share it.
import { unknownWhenDifferent } from './shared-line.ts';
import type { HoursPeriod, ItemKind, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

/** Every resort uses exactly this url, so that they share one request. */
export const FNUGG_URL =
  'https://api.fnugg.no/search?size=300&sourceFields=id,name,resort_open,resort_open_override,resort_opening_date,resort_closing_date,opening_hours,lifts.list,slopes.list';

interface Day {
  from?: string;
  to?: string;
  closed?: boolean;
}
interface Listed {
  name: string;
  status: string;
}
interface Resort {
  id: number;
  name: string;
  /** What Fnugg makes of the next three: switched on, and today is within the season. */
  resort_open: boolean;
  resort_open_override: boolean;
  resort_opening_date?: string;
  resort_closing_date?: string;
  opening_hours?: Record<string, Day | (Day & { date: string })[]>;
  lifts?: { list?: Listed[] };
  slopes?: { list?: Listed[] };
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** Both season dates of a resort that hasn't filled them in. */
const NO_DATE = '2050-01-01';
const TIME = /^\d{2}:\d{2}$/;

const PREFIX: Record<ItemKind, RegExp> = {
  // "1a. Øvre Olympiabakke", "13a.Minicross", "11-Ølkorken", "13 - Turistsenteret", "1 Barnebakken", "Bakke 1 Bestemorbakken", "Nr 2 Park for barn"
  run: /^(?:(?:Bakke|Nr)\s+)?(\d{1,3}[a-zæøå]?)(?:\s*[.:-]\s*|\s+)(?=\p{L})/iu,
  // "A. Olympic Express", "F1. …", "G-Slaattaheisen", "2 - …"; not "T-krok" (a T-bar) or "3-seters stolheis"
  lift: /^(?:([A-ZÆØÅ]{1,2}\d?)\s*\.\s*|((?!T-)[A-ZÆØÅ])\s*-\s*|(\d{1,2})(?:\s*\.\s*|\s+-\s*|-\s+))(?=[\p{L}\d])/u,
};

function resortIn(raw: RawResponses, config: ResortConfig, id: number): Resort {
  if (!raw.fnugg) throw new Error(`${config.id}: missing "fnugg" response`);
  const found = (JSON.parse(raw.fnugg) as { hits?: { hits?: { _source: Resort }[] } }).hits?.hits?.find((h) => h._source.id === id);
  if (!found) throw new Error(`${config.id}: no resort ${id} in Fnugg's list`);
  return found._source;
}

function exceptionFor(resort: Resort, today: string): Day | undefined {
  const days = resort.opening_hours?.exception_days;
  return Array.isArray(days) ? days.find((d) => d.date.startsWith(today)) : undefined;
}

function hoursFor(resort: Resort, today: string): Day | undefined {
  const weekday = WEEKDAYS[new Date(`${today}T00:00:00Z`).getUTCDay()];
  return exceptionFor(resort, today) ?? (resort.opening_hours?.[weekday] as Day | undefined);
}

export interface FnuggOptions {
  /** For a resort that has been seen running lifts while its switch or its weekly hours said closed: during the season,
   *  those two make the status unknown, not closed, as long as a lift is listed as open. */
  doubtClosed?: boolean;
  /** Groups of items that can't be told apart on the map, by their keys in matching.yaml ("lift:2", "run:Sletta"): while the
   *  states in a group differ, all of them are unknown. */
  alike?: string[][];
}

/** What the resort as a whole says, when that overrules the state of each lift and run. */
function resortWide(resort: Resort, today: string, { doubtClosed }: FnuggOptions): { status: ItemStatus; basis: string } | undefined {
  const starts = resort.resort_opening_date?.slice(0, 10);
  const ends = resort.resort_closing_date?.slice(0, 10);
  // This season's start with last season's end: the switch may well be last season's too.
  if (starts && ends && ends < starts && starts <= today) return { status: 'unknown', basis: 'the season dates are out of date' };
  const inSeason = !!starts && !!ends && starts <= today && today <= ends;
  const doubt = doubtClosed && inSeason && !!resort.lifts?.list?.some((l) => l.status === '1');
  const contradiction = { status: 'unknown', basis: 'the resort is marked as closed, but has open lifts' } as const;
  if (!resort.resort_open_override && doubt && !exceptionFor(resort, today)?.closed) return contradiction;
  if (!resort.resort_open_override) return { status: 'closed', basis: 'the resort is marked as closed' };
  if (!resort.resort_open && starts !== NO_DATE) {
    if (starts && starts > today) return { status: 'closed', basis: `the season starts on ${starts}` };
    // Over for the season, or running with last season's dates still in place.
    return { status: 'unknown', basis: 'the season dates are out of date' };
  }
  if (hoursFor(resort, today)?.closed) return doubt && !exceptionFor(resort, today) ? contradiction : { status: 'closed', basis: 'the resort is closed today' };
  return undefined;
}

function listItems(kind: ItemKind, list: Listed[] = []): SourceItem[] {
  const items = list.map(({ name, status }) => {
    const full = name.replace(/\s+/g, ' ').trim();
    const prefix = PREFIX[kind].exec(full);
    return {
      id: prefix?.slice(1).find(Boolean),
      name: prefix ? full.slice(prefix[0].length) : full,
      status,
    };
  });
  const uses = (id: string) => items.filter((i) => i.id?.toLowerCase() === id.toLowerCase()).length;
  return items.map(({ id, name, status }) => ({
    kind,
    source_name: name,
    ...(id && uses(id) === 1 ? { source_id: id } : {}),
    status: status === '1' ? 'open' : status === '0' ? 'closed' : 'unknown',
    raw_status: status,
  }));
}

/** The adapter for a resort, by its Fnugg id (the number in https://api.fnugg.no/get/resort/13). */
export function fnuggAdapter(id: number, options: FnuggOptions = {}) {
  return {
    parse(raw: RawResponses, config: ResortConfig, _failed: unknown, today: string): SourceItem[] {
      const resort = resortIn(raw, config, id);
      const items = [...listItems('lift', resort.lifts?.list), ...listItems('run', resort.slopes?.list)];
      for (const kind of ['lift', 'run'] as const) {
        if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`${config.id}: no ${kind}s with a state on Fnugg`);
      }
      const overall = resortWide(resort, today, options);
      if (overall) return items.map((i) => ({ ...i, ...overall }));
      for (const keys of options.alike ?? []) {
        unknownWhenDifferent(items.filter((i) => keys.includes(`${i.kind}:${i.source_id ?? i.source_name}`)));
      }
      return items;
    },
    hours(raw: RawResponses, config: ResortConfig, today: string): HoursPeriod[] {
      const resort = resortIn(raw, config, id);
      const day = hoursFor(resort, today);
      if (resortWide(resort, today, options) || !day || !TIME.test(day.from ?? '') || !TIME.test(day.to ?? '') || day.from! >= day.to!) return [];
      return [{ opens: day.from!, closes: day.to!, from: today, to: today }];
    },
  } satisfies StatusAdapter;
}
