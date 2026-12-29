// The MtnPowder feed (https://www.mtnpowder.com/feed?resortId=<id>), which the mountain report pages of its resorts show:
//   { LastUpdate, MountainAreas: [{ Name, Trails: [{ Name, Difficulty, StatusEnglish, ... }], Lifts: [{ Name, StatusEnglish, Hours, ... }] }] }
// LastUpdate is when the feed was built, at the same moment for every resort, so an old one means the feed is stuck. The
// resort's own edits have times of their own (UpdateDate); a lift that opens every day can keep an old one all season.
// StatusEnglish is what applies at the time of the feed: a lift the resort has set to open (StatusId 0) reads "scheduled"
// or "closed" outside its hours. So the words are read here, not StatusId.
import type { Hours, HoursPeriod, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime, widest } from '../../scripts/lib/hours.ts';
import { localDate } from '../../scripts/lib/schedule.ts';

interface Item {
  Name: string;
  StatusId?: number;
  StatusEnglish?: string;
}
interface Trail extends Item {
  Difficulty?: string;
  Nordic?: string;
}
interface Lift extends Item {
  LiftType?: string;
  Hours?: Record<string, { Open?: string; Close?: string } | undefined>;
}
interface Area {
  Name: string;
  Trails?: Trail[];
  Lifts?: Lift[];
}
interface Feed {
  LastUpdate: string;
  MountainAreas: Area[];
}

export interface MtnPowderOptions {
  /** Names the mountain an area is on, for a resort with several; it's put before the area in the sector. */
  mountain?: (area: string) => string;
  /** Areas whose trails aren't runs. Uphill, cross-country and snowshoe routes are always left out. */
  skipAreas?: RegExp;
  /** Lifts, by name, that don't count towards the runs' hours, besides the carpets. */
  noRunHours?: RegExp;
}

type Reading = { status: ItemStatus; basis?: string };

const SCHOOL_ONLY: Reading = { status: 'closed', basis: 'open for ski school only' };
const ON_HOLD: Reading = { status: 'closed', basis: 'on hold' };

/** States that mean the same at any time of day. Anything not listed is unknown. */
const STATES: Record<string, Reading> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  hold: ON_HOLD,
  weather_hold: { status: 'closed', basis: 'on hold because of the weather' },
  wind_hold: { status: 'closed', basis: 'on hold because of wind' },
  wind_closure: { status: 'closed', basis: 'closed because of wind' },
  delayed: { status: 'closed', basis: 'opening delayed' },
  '30_minutes_or_less': { status: 'closed', basis: 'opening within 30 minutes' },
  pending_mitigation: { status: 'closed', basis: 'closed until avalanche control is done' },
  closed_race_in_progress: { status: 'closed', basis: 'closed for a race or event' },
  open_ski_school_only: SCHOOL_ONLY,
  open_ski_ride_school_only: SCHOOL_ONLY,
  lower_open: { status: 'unknown', basis: 'only the lower part is open' },
  upper_open: { status: 'unknown', basis: 'only the upper part is open' },
  // Deer Valley's. It seems to be about grooming; nothing found says whether the run is open.
  groomers_choice: { status: 'unknown', basis: 'listed as "Groomer\'s Choice", not as open or closed' },
  anticipated_weather_impact: { status: 'unknown', basis: 'may not open because of the weather' },
};

// Not the Touring flag: that's on ordinary runs where walking up is allowed (Crystal's Quicksilver).
const NOT_A_RUN = /snowshoe|uphill/i;
const CARPET = /carpet/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readFeed(raw: RawResponses, resortId: string): Feed {
  if (!raw.mtnpowder) throw new Error(`${resortId}: missing "mtnpowder" response`);
  let feed: Partial<Feed> | null;
  try {
    feed = JSON.parse(raw.mtnpowder) as Partial<Feed> | null;
  } catch {
    throw new Error(`${resortId}: the MtnPowder feed is not JSON`);
  }
  if (Number.isNaN(Date.parse(feed?.LastUpdate ?? ''))) throw new Error(`${resortId}: unexpected LastUpdate "${feed?.LastUpdate}"`);
  for (const kind of ['Trails', 'Lifts'] as const) {
    if (!feed!.MountainAreas?.some((a) => a[kind]?.length)) throw new Error(`${resortId}: the MtnPowder feed has no ${kind.toLowerCase()}`);
  }
  return feed as Feed;
}

/** The feed's weekday and time of day in the resort's timezone. */
function feedClock(feed: Feed, timeZone: string): { weekday: string; time: string } {
  const at = new Date(feed.LastUpdate);
  return {
    weekday: new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' }).format(at),
    time: new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at),
  };
}

function hoursOf(l: Lift, weekday: string): Hours | undefined {
  const opens = parseTime(l.Hours?.[weekday]?.Open);
  const closes = parseTime(l.Hours?.[weekday]?.Close);
  return opens && closes && opens < closes ? { opens, closes } : undefined;
}

function reading(state: string | undefined, hours: Hours | undefined, time: string): Reading {
  if (state === 'scheduled' || state === 'expected') {
    // Due to open today. Past its opening time that's no longer evidence that it runs (a late or weather-held start).
    return hours && time < hours.opens
      ? { status: 'open', basis: `${state} to open today` }
      : { status: 'unknown', basis: `${state}, but not reported open yet` };
  }
  return STATES[state ?? ''] ?? { status: 'unknown' };
}

const rawStatus = (i: Item) => `${i.StatusEnglish} (${i.StatusId})`;

/** The adapter for a resort whose `mtnpowder` source is its MtnPowder feed; most need no options. */
export function mtnPowderAdapter(options: MtnPowderOptions = {}) {
  const { mountain, skipAreas, noRunHours } = options;
  return {
    parse(raw, config) {
      const feed = readFeed(raw, config.id);
      const { weekday, time } = feedClock(feed, config.timezone);
      const sector = (area: string) => (mountain ? `${mountain(clean(area))} · ${clean(area)}` : clean(area));

      const trails = feed.MountainAreas.filter((a) => !skipAreas?.test(a.Name))
        .flatMap((a) => (a.Trails ?? []).map((t) => ({ ...t, Name: clean(t.Name), area: clean(a.Name) })))
        .filter((t) => t.Nordic !== 'Yes' && !NOT_A_RUN.test(t.Difficulty ?? ''));
      // Different runs can share a name; the area tells them apart.
      const areasOf = new Map<string, Set<string>>();
      for (const t of trails) areasOf.set(t.Name, (areasOf.get(t.Name) ?? new Set()).add(t.area));
      const runs = trails.map(
        (t): SourceItem => ({
          kind: 'run',
          source_name: areasOf.get(t.Name)!.size > 1 ? `${t.Name} (${t.area})` : t.Name,
          ...reading(t.StatusEnglish, undefined, time),
          raw_status: rawStatus(t),
          sector: sector(t.area),
        }),
      );
      const lifts = feed.MountainAreas.flatMap((a) =>
        (a.Lifts ?? []).map((l): SourceItem => {
          const hours = hoursOf(l, weekday);
          return {
            kind: 'lift',
            source_name: clean(l.Name),
            ...reading(l.StatusEnglish, hours, time),
            raw_status: rawStatus(l),
            sector: sector(a.Name),
            ...(hours ? { hours } : {}),
          };
        }),
      );
      return [...runs, ...lifts];
    },

    updatedAt(raw, config) {
      return new Date(readFeed(raw, config.id).LastUpdate);
    },

    /** For the runs: from the first lift's opening to the last one's closing, without the carpets, which serve no runs. */
    hours(raw, config): HoursPeriod[] {
      const feed = readFeed(raw, config.id);
      const { weekday, time } = feedClock(feed, config.timezone);
      const date = localDate(new Date(feed.LastUpdate), config.timezone);
      // StatusId 0 keeps a lift that ran today in after it has closed for the night.
      const today = feed.MountainAreas.flatMap((a) => a.Lifts ?? []).filter(
        (l) => !CARPET.test(l.LiftType ?? '') && !noRunHours?.test(l.Name) && (l.StatusId === 0 || reading(l.StatusEnglish, hoursOf(l, weekday), time).status !== 'closed'),
      );
      const hours = widest(today.map((l) => hoursOf(l, weekday)));
      return hours ? [{ ...hours, from: date, to: date }] : [];
    },
  } satisfies StatusAdapter;
}
