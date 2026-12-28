import type { HoursPeriod, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON API behind the official "Geöffnete Pisten & Lifte" page (see resort.yaml). `data` has one object per
// lift and run; only lifts have a liftType.
//
// Status mapping (isOpen, which is what the page shows): true -> open, false -> closed, anything else -> unknown.
//
// The four areas number their lifts and runs separately, so the numbers aren't used as source_id; items match by name.
// lastUpdate is when someone last edited that item, not when the list was checked, so it isn't used as an update time.

interface OpeningTime { startTime: string; endTime: string; [day: `is${string}Open`]: boolean }
interface Activity {
  name: { de: string };
  liftType: string | null;
  isOpen?: boolean | null;
  areas?: { rid: string }[];
  openingSchedules?: { validFrom: string; validTo: string; openingTimes?: OpeningTime[] }[];
}

/** An item can be in several areas; Rein in Taufers is also in Weißenbach's, so that one comes last. */
const AREAS: [string, string][] = [
  ['0E9790D2D4BD4F84B1E0055BC96277E4', 'Klausberg'],
  ['4096611E0BDA4794BB8983B897A68F7C', 'Speikboden'],
  ['D35C0B3F5214422B92931F7F0115B8BA', 'Rein in Taufers'],
  ['30AEFC9CE5AA42049A130AF808E1E4B6', 'Weißenbach'],
];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

function activities(raw: RawResponses): Activity[] {
  if (!raw.official) throw new Error('ahrntal: missing raw response "official"');
  const { data } = JSON.parse(raw.official) as { data?: Activity[] };
  if (!Array.isArray(data) || !data.length || data.some((a) => !a.name?.de || !('isOpen' in a) || !('liftType' in a))) {
    throw new Error('ahrntal: unrecognised response "official"');
  }
  return data;
}

const nameOf = (a: Activity) => a.name.de.trim();

function mapStatus(isOpen: unknown): ItemStatus {
  if (isOpen === true) return 'open';
  if (isOpen === false) return 'closed';
  return 'unknown';
}

/** Periods with the same hours every day. The one lift with other hours on some days and evenings gets none. */
function periods(a: Activity): HoursPeriod[] {
  const all = (a.openingSchedules ?? []).flatMap(({ validFrom, validTo, openingTimes }): HoursPeriod[] => {
    const [time, ...more] = openingTimes ?? [];
    if (!time || more.length || !DAYS.every((d) => time[`is${d}Open`])) return [];
    return [{ item: nameOf(a), from: validFrom.slice(0, 10), to: validTo.slice(0, 10), opens: time.startTime.slice(0, 5), closes: time.endTime.slice(0, 5) }];
  });
  const contradicts = (p: HoursPeriod, q: HoursPeriod) =>
    p.from! <= q.to! && q.from! <= p.to! && (p.opens !== q.opens || p.closes !== q.closes);
  return all.filter((p) => !all.some((q) => contradicts(p, q)));
}

const adapter: StatusAdapter = {
  parse(raw) {
    return activities(raw).map((a): SourceItem => {
      const sector = AREAS.find(([rid]) => a.areas?.some((x) => x.rid === rid))?.[1];
      return {
        kind: a.liftType ? 'lift' : 'run',
        source_name: nameOf(a),
        status: mapStatus(a.isOpen),
        raw_status: `isOpen: ${a.isOpen}`,
        ...(sector ? { sector } : {}),
      };
    });
  },
  // Lifts first: a run named like its lift gets the lift's hours.
  hours(raw) {
    const all = activities(raw);
    return [...all.filter((a) => a.liftType), ...all.filter((a) => !a.liftType)].flatMap(periods);
  },
};

export default adapter;
