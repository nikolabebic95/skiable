// The terrain and lift status page of Vail Resorts' sites (/the-mountain/mountain-conditions/terrain-and-lift-status.aspx,
// or lift-and-terrain-status.aspx on some). It embeds its data twice as `FR.TerrainStatusFeed = {...}`: once with numeric
// codes and once with the words the page shows. This reads the one with words:
//   { Date, Lifts: [{ Name, Status, Mountain, OpenTime, CloseTime }], GroomingAreas: [{ Name, Trails: [{ Name, IsOpen }] }] }
// Lift statuses (the page's own list): Closed, Open, On-Hold, Scheduled, Unknown.
// Date is when the page was built, always in Mountain Time; OpenTime and CloseTime are in the resort's own time.
import type { HoursPeriod, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface Lift {
  Name: string;
  Status: string;
  Type?: string;
  Mountain?: string;
  OpenTime?: string | null;
  CloseTime?: string | null;
}
interface Trail {
  Name: string;
  IsOpen?: unknown;
}
interface Feed {
  Date: string;
  Lifts: Lift[];
  GroomingAreas: { Name: string; Trails?: Trail[] }[];
}

export interface VailResortsOptions {
  /** The area name put behind a run's name when several areas have a run of that name. Default: the whole name. */
  areaLabel?: (area: string) => string;
  /** The lift's sector, from its `Mountain`. Default: as it is. */
  liftSector?: (mountain: string) => string;
  /** Finds a lift's number in its name (group 1), where the site puts it there; it's matched with OpenStreetMap's ref. */
  liftNumber?: RegExp;
  /** Lifts, by name, that don't count towards the runs' hours, besides the carpets. */
  noRunHours?: RegExp;
  /**
   * Reads "OnHold", the feed's own spelling, as on hold instead of unknown, and drops hours that don't run forwards
   * ("08:00-04:00"). Not the default, so that the resorts added before this was noticed keep their results.
   */
  strictFeed?: boolean;
}

const MARKER = /FR\.TerrainStatusFeed\s*=\s*(?=\{)/g;
const TIME = /^\d{2}:\d{2}$/;

/** The JSON object starting at `start`, ending at its matching brace (braces inside strings don't count). */
function objectAt(html: string, start: number, resortId: string): string {
  let depth = 0;
  let inString = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error(`${resortId}: TerrainStatusFeed is cut off`);
}

function readFeed(raw: RawResponses, resortId: string): Feed {
  const html = raw.official;
  if (!html) throw new Error(`${resortId}: missing "official" response`);
  const feeds = [...html.matchAll(MARKER)].map((m) => JSON.parse(objectAt(html, m.index + m[0].length, resortId)) as Feed);
  if (!feeds.length) throw new Error(`${resortId}: no TerrainStatusFeed on the page`);
  const feed = feeds.find((f) => f.Lifts?.length && f.Lifts.every((l) => typeof l.Status === 'string'));
  if (!feed) throw new Error(`${resortId}: no TerrainStatusFeed with lift statuses in words`);
  if (!feed.GroomingAreas?.some((a) => a.Trails?.length)) throw new Error(`${resortId}: TerrainStatusFeed has no trails`);
  if (Number.isNaN(Date.parse(feed.Date))) throw new Error(`${resortId}: unexpected feed date "${feed.Date}"`);
  return feed;
}

function hoursOf(l: Lift): { opens: string; closes: string } | undefined {
  return TIME.test(l.OpenTime ?? '') && TIME.test(l.CloseTime ?? '') ? { opens: l.OpenTime!, closes: l.CloseTime! } : undefined;
}

function liftStatus(l: Lift, clock: string): { status: ItemStatus; basis?: string } {
  switch (l.Status) {
    case 'Open':
      return { status: 'open' };
    case 'Closed':
      return { status: 'closed' };
    case 'On-Hold':
      return { status: 'closed', basis: 'on hold' };
    case 'Scheduled': {
      // Due to open today. Past its opening time that's no longer evidence that it runs (a late or weather-held start).
      const hours = hoursOf(l);
      return hours && clock < hours.opens
        ? { status: 'open', basis: 'scheduled to open today' }
        : { status: 'unknown', basis: 'scheduled, but not reported open yet' };
    }
    default:
      return { status: 'unknown' };
  }
}

function withoutBackwardHours(l: Lift): Lift {
  const hours = hoursOf(l);
  return hours && hours.opens >= hours.closes ? { ...l, OpenTime: null, CloseTime: null } : l;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The adapter for a Vail Resorts site whose status page is the `official` source; most need no options. */
export function vailResortsAdapter(options: VailResortsOptions = {}) {
  const { areaLabel = (a) => a, liftSector = (m) => m, liftNumber, noRunHours, strictFeed } = options;
  const read = (raw: RawResponses, resortId: string): Feed => {
    const feed = readFeed(raw, resortId);
    return strictFeed ? { ...feed, Lifts: feed.Lifts.map(withoutBackwardHours) } : feed;
  };
  return {
    parse(raw, config) {
      const feed = read(raw, config.id);
      const clock = new Intl.DateTimeFormat('en-GB', { timeZone: config.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(feed.Date));
      const lifts = feed.Lifts.map((l): SourceItem => {
        const hours = hoursOf(l);
        const number = liftNumber?.exec(clean(l.Name))?.[1];
        return {
          kind: 'lift',
          ...(number ? { source_id: number } : {}),
          source_name: clean(l.Name),
          ...(strictFeed && l.Status === 'OnHold' ? liftStatus({ ...l, Status: 'On-Hold' }, clock) : liftStatus(l, clock)),
          raw_status: l.Status,
          ...(l.Mountain ? { sector: liftSector(l.Mountain) } : {}),
          ...(hours ? { hours } : {}),
        };
      });
      // Different runs can share a name; the area tells them apart.
      const areasOf = new Map<string, Set<string>>();
      for (const a of feed.GroomingAreas) for (const t of a.Trails ?? []) areasOf.set(t.Name, (areasOf.get(t.Name) ?? new Set()).add(a.Name));
      const runs = feed.GroomingAreas.flatMap((a) =>
        (a.Trails ?? []).map(
          (t): SourceItem => ({
            kind: 'run',
            source_name: areasOf.get(t.Name)!.size > 1 ? `${clean(t.Name)} (${areaLabel(a.Name)})` : clean(t.Name),
            status: t.IsOpen === true ? 'open' : t.IsOpen === false ? 'closed' : 'unknown',
            raw_status: `IsOpen: ${t.IsOpen}`,
            sector: clean(a.Name),
          }),
        ),
      );
      return [...runs, ...lifts];
    },

    /** For the runs: from the first lift's opening to the last one's closing, without the carpets, which serve no runs. */
    hours(raw, config): HoursPeriod[] {
      const hours = read(raw, config.id)
        .Lifts.filter((l) => l.Status !== 'Closed' && l.Type !== 'conveyor' && !noRunHours?.test(l.Name))
        .flatMap((l) => hoursOf(l) ?? []);
      if (!hours.length) return [];
      return [{ opens: hours.map((h) => h.opens).sort()[0], closes: hours.map((h) => h.closes).sort().at(-1)! }];
    },
  } satisfies StatusAdapter;
}
