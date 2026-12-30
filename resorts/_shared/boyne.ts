// The mountain reports of Boyne Resorts' sites (/api/reportpal?resortName=<code>&useReportPal=true on the resort's own site):
//   { liftsUpdated, trailsUpdated, facilities: { areas: { area: [{ name, lifts: { lift: [...] }, trails: { trail: [...] } }] } } }
//   lift:  { name, type, status, openTime: "09:00", closeTime: "16:00", comment }
//   trail: { name, type, status, comment }
// The states and how to read them are those of the report page itself, which counts "scheduled" and "delayed" as not open.
// Terrain parks, gates and tubing have lists of their own, outside the report's trail count, and aren't read, except the parks a resort asks for.
import type { Hours, HoursPeriod, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTime, widest } from '../../scripts/lib/hours.ts';

interface Item {
  name: string;
  type?: string | null;
  status?: string | null;
  comment?: string | null;
}
interface Lift extends Item {
  openTime?: string | null;
  closeTime?: string | null;
}
interface Area {
  name: string;
  lifts?: { lift?: Lift[] | null } | null;
  trails?: { trail?: Item[] | null } | null;
  freestyleTerrain?: { parks?: { park?: Item[] | null } | null } | null;
}
interface Report {
  liftsUpdated?: string | null;
  trailsUpdated?: string | null;
  facilities?: { areas?: { area?: Area[] | null } | null } | null;
}

export interface BoyneOptions {
  /** For a report that has hours for only some of its areas: publish them per area, not as the whole resort's. */
  hoursPerArea?: boolean;
  /** Terrain parks to give as runs too: those with a line of their own on the map. The others lie on trails, some with the same name. */
  parks?: RegExp;
}

type Reading = { status: ItemStatus; basis?: string };

/** Anything not listed is unknown. */
const STATES: Record<string, Reading> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  'on hold': { status: 'closed', basis: 'on hold' },
  delayed: { status: 'closed', basis: 'opening delayed' },
  // Due to open today, but the report doesn't say when it was fetched, so there's no telling whether that time has passed.
  scheduled: { status: 'unknown', basis: 'scheduled, but not reported open yet' },
};

const NOT_RUNS = /uphill|nordic/i;
const CARPET = /carpet|tow/i;

const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

function areasOf(raw: RawResponses, resortId: string): Area[] {
  if (!raw.boyne) throw new Error(`${resortId}: missing "boyne" response`);
  let report: Report | null;
  try {
    report = JSON.parse(raw.boyne) as Report | null;
  } catch {
    throw new Error(`${resortId}: the mountain report is not JSON`);
  }
  const areas = report?.facilities?.areas?.area ?? [];
  if (!areas.some((a) => a.lifts?.lift?.length)) throw new Error(`${resortId}: the mountain report has no lifts`);
  if (!areas.some((a) => a.trails?.trail?.length)) throw new Error(`${resortId}: the mountain report has no trails`);
  return areas;
}

/** The state, corrected by what the staff wrote next to it. */
function reading(i: Item): Reading {
  const state = STATES[clean(i.status).toLowerCase()] ?? { status: 'unknown' };
  const comment = clean(i.comment);
  if (state.status === 'open' && /\blessons? only\b/i.test(comment)) return { status: 'closed', basis: 'open for ski school only' };
  if ((state.status === 'open' && /\bonly$/i.test(comment)) || (state.status === 'closed' && /^open (from|to|above|below)\b/i.test(comment))) {
    return { status: 'unknown', basis: 'only part of it is open' };
  }
  return state;
}

const HOUR = String.raw`(\d{1,2})(?::(\d{2}))?\s*([AP]M)`;
const COMMENT_HOURS = new RegExp(`${HOUR}\\s*-\\s*${HOUR}`, 'i');

/** Sunday River writes the day's hours in the comment ("8AM-3:30PM") and leaves others in the time fields. */
function hoursOf(l: Lift): Hours | undefined {
  const m = COMMENT_HOURS.exec(clean(l.comment));
  const opens = parseTime(m ? `${m[1]}:${m[2] ?? '00'} ${m[3]}` : l.openTime);
  const closes = parseTime(m ? `${m[4]}:${m[5] ?? '00'} ${m[6]}` : l.closeTime);
  return opens && closes && opens < closes ? { opens, closes } : undefined;
}

/** The adapter for a resort whose `boyne` source is its report. */
export function boyneAdapter({ hoursPerArea = false, parks }: BoyneOptions = {}) {
  return {
    parse(raw, config) {
      return areasOf(raw, config.id).flatMap((a): SourceItem[] => {
        const sector = clean(a.name);
        const item = (kind: SourceItem['kind'], i: Item): SourceItem => ({
          kind,
          source_name: clean(i.name),
          ...reading(i),
          raw_status: clean(i.status),
          sector,
        });
        const trails = NOT_RUNS.test(sector) ? [] : (a.trails?.trail ?? []).filter((t) => !/cross country/i.test(t.type ?? ''));
        const lifts = (a.lifts?.lift ?? []).map((l) => {
          const hours = hoursOf(l);
          return { ...item('lift', l), ...(hours ? { hours } : {}) };
        });
        const parkRuns = (a.freestyleTerrain?.parks?.park ?? []).filter((p) => parks?.test(clean(p.name)));
        return [...[...trails, ...parkRuns].map((t) => item('run', t)), ...lifts];
      });
    },

    /** For the runs: from the first lift's opening to the last one's closing, without closed lifts, carpets and tows. */
    hours(raw, config): HoursPeriod[] {
      const perArea = areasOf(raw, config.id).flatMap((a) => {
        const lifts = (a.lifts?.lift ?? []).filter((l) => !CARPET.test(l.type ?? ''));
        const running = widest(lifts.filter((l) => reading(l).status !== 'closed').map(hoursOf));
        // With no period at all, the hours of the closed lifts would be shown for the whole resort.
        const hours = running ?? (hoursPerArea ? widest(lifts.map(hoursOf)) : undefined);
        return hours ? [{ ...hours, sector: clean(a.name) }] : [];
      });
      if (hoursPerArea) return perArea;
      const hours = widest(perArea);
      return hours ? [hours] : [];
    },

    /** The lifts' or the trails' last edit; `updated` also moves when only the written report changes. */
    sourceChangedAt(raw) {
      const report = JSON.parse(raw.boyne) as Report;
      return [report.liftsUpdated, report.trailsUpdated].flatMap((t) => t ?? []).sort().at(-1);
    },
  } satisfies StatusAdapter;
}
