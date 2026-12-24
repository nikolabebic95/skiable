// Whistler Blackcomb's status page embeds its data twice as `FR.TerrainStatusFeed = {...}`: once with numeric codes and
// once with the words the page shows. This reads the one with words:
//   { Date, Lifts: [{ Name, Status, Mountain, OpenTime, CloseTime }], GroomingAreas: [{ Name, Trails: [{ Name, IsOpen }] }] }
// Lift statuses (the page's own list): Closed, Open, On-Hold, Scheduled, Unknown.
import type { HoursPeriod, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

interface Lift {
  Name: string;
  Status: string;
  Type?: string;
  Mountain?: string;
  OpenTime?: string;
  CloseTime?: string;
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

const MARKER = /FR\.TerrainStatusFeed\s*=\s*(?=\{)/g;
const TIME = /^\d{2}:\d{2}$/;

/** The JSON object starting at `start`, ending at its matching brace (braces inside strings don't count). */
function objectAt(html: string, start: number): string {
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
  throw new Error('whistler: TerrainStatusFeed is cut off');
}

function readFeed(html: string | undefined): Feed {
  if (!html) throw new Error('whistler: missing "official" response');
  const feeds = [...html.matchAll(MARKER)].map((m) => JSON.parse(objectAt(html, m.index + m[0].length)) as Feed);
  if (!feeds.length) throw new Error('whistler: no TerrainStatusFeed on the page');
  const feed = feeds.find((f) => f.Lifts?.length && f.Lifts.every((l) => typeof l.Status === 'string'));
  if (!feed) throw new Error('whistler: no TerrainStatusFeed with lift statuses in words');
  if (!feed.GroomingAreas?.some((a) => a.Trails?.length)) throw new Error('whistler: TerrainStatusFeed has no trails');
  if (Number.isNaN(Date.parse(feed.Date))) throw new Error(`whistler: unexpected feed date "${feed.Date}"`);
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

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export default {
  parse(raw, config) {
    const feed = readFeed(raw.official);
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone: config.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(feed.Date));
    const lifts = feed.Lifts.map((l): SourceItem => {
      const hours = hoursOf(l);
      return {
        kind: 'lift',
        source_name: clean(l.Name),
        ...liftStatus(l, clock),
        raw_status: l.Status,
        ...(l.Mountain ? { sector: l.Mountain.replace(/ Lifts$/, '') } : {}),
        ...(hours ? { hours } : {}),
      };
    });
    // Two different runs are called Expressway, one on each mountain; the area tells them apart.
    const areasOf = new Map<string, Set<string>>();
    for (const a of feed.GroomingAreas) for (const t of a.Trails ?? []) areasOf.set(t.Name, (areasOf.get(t.Name) ?? new Set()).add(a.Name));
    const runs = feed.GroomingAreas.flatMap((a) =>
      (a.Trails ?? []).map(
        (t): SourceItem => ({
          kind: 'run',
          source_name: areasOf.get(t.Name)!.size > 1 ? `${clean(t.Name)} (${a.Name.split(' / ')[0]})` : clean(t.Name),
          status: t.IsOpen === true ? 'open' : t.IsOpen === false ? 'closed' : 'unknown',
          raw_status: `IsOpen: ${t.IsOpen}`,
          sector: clean(a.Name),
        }),
      ),
    );
    return [...runs, ...lifts];
  },

  /** For the runs: the lifts on the mountain. The valley sections run on until 17:30 for the ride down, and carpets serve no runs. */
  hours(raw): HoursPeriod[] {
    const hours = readFeed(raw.official)
      .Lifts.filter((l) => l.Status !== 'Closed' && l.Type !== 'conveyor' && !/- Lower$/.test(l.Name))
      .flatMap((l) => hoursOf(l) ?? []);
    if (!hours.length) return [];
    return [{ opens: hours.map((h) => h.opens).sort()[0], closes: hours.map((h) => h.closes).sort().at(-1)! }];
  },
} satisfies StatusAdapter;
