import type { Hours, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON behind the status widget on https://hemavan.nu/skidakning/pist-och-vaderrapport/.
//   {"skiAreaHours":{"state":"open", …},"areas":[{"_id":"skiarea-kungs","title":"Kungs"}, …],
//    "lifts":[{"code":"A","name":"Syterliften","areaId":"skiarea-syterbyn","state":{"status":"closed","updatedAt":"…"},
//      "place":{"businessPeriods":[{"openingPeriods":[{"startDate":"2026-12-18","endDate":"2027-02-19",
//        "weekSchedule":{"monday":{"status":"open","opens":"10:00","closes":"14:00"}, …},
//        "exceptions":[{"date":"2026-12-24","status":"open","opens":"10:00","closes":"14:00"}]}, …]}]}}, …],
//    "slopes":[{"number":5,"name":"Bäcken","areaId":"skiarea-gondol","state":{"open":true,"updatedAt":"…"}}, …]}
// The lifts' states are set by hand and stay when a lift stops for the day; the timetable is separate. The skicross and
// the snow park have no number. The cross-country trails ("trails") are left out.

interface Day {
  status: string;
  opens?: string | null;
  closes?: string | null;
}
interface OpeningPeriod {
  startDate: string;
  endDate: string;
  weekSchedule?: Record<string, Day>;
  exceptions?: (Day & { date: string })[] | null;
}
interface Feed {
  skiAreaHours?: { state?: string };
  areas: { _id: string; title: string }[];
  lifts: {
    code: string;
    name: string;
    areaId: string;
    state: { status: string; updatedAt?: string };
    place?: { businessPeriods?: { openingPeriods?: OpeningPeriod[] | null }[] | null };
  }[];
  slopes: { number: number | null; name: string; areaId: string; state: { open: boolean | null; updatedAt?: string } }[];
  report?: { publishedAt?: string };
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function readFeed(raw: RawResponses): Feed {
  if (!raw.hemavan) throw new Error('hemavan: missing "hemavan" response');
  const feed = JSON.parse(raw.hemavan) as Feed;
  if (!feed.lifts?.some((l) => /^(open|closed)$/.test(l.state?.status))) throw new Error('hemavan: no lifts with a state in the feed');
  if (!feed.slopes?.some((s) => typeof s.state?.open === 'boolean')) throw new Error('hemavan: no slopes with a state in the feed');
  return feed;
}

function timetable(lift: Feed['lifts'][number], today: string): Day | undefined {
  const weekday = WEEKDAYS[new Date(`${today}T00:00:00Z`).getUTCDay()];
  const period = lift.place?.businessPeriods?.flatMap((b) => b.openingPeriods ?? []).find((p) => p.startDate <= today && today <= p.endDate);
  return period?.exceptions?.find((e) => e.date === today) ?? period?.weekSchedule?.[weekday];
}

const adapter = {
  parse(raw, _config, _failed, today) {
    const feed = readFeed(raw);
    const sector = (id: string) => {
      const title = feed.areas?.find((a) => a._id === id)?.title;
      return title ? { sector: title } : {};
    };
    const lifts = feed.lifts.map((l): SourceItem => {
      const day = today ? timetable(l, today) : undefined;
      const hours: Hours | undefined = day?.status === 'open' && day.opens && day.closes ? { opens: day.opens, closes: day.closes } : undefined;
      const notToday = l.state.status === 'open' && day?.status === 'closed';
      return {
        kind: 'lift',
        source_id: l.code,
        source_name: l.name.trim(),
        status: notToday ? 'closed' : l.state.status === 'open' || l.state.status === 'closed' ? l.state.status : 'unknown',
        ...(notToday ? { basis: 'closed today by its timetable' } : {}),
        raw_status: l.state.status,
        ...sector(l.areaId),
        ...(hours ? { hours } : {}),
      };
    });
    const runs = feed.slopes.map((s): SourceItem => ({
      kind: 'run',
      ...(s.number ? { source_id: String(s.number) } : {}),
      source_name: s.name.trim(),
      status: s.state.open === true ? 'open' : s.state.open === false ? 'closed' : 'unknown',
      raw_status: String(s.state.open),
      ...sector(s.areaId),
    }));
    const items = [...lifts, ...runs];
    if (feed.skiAreaHours?.state !== 'closed') return items;
    return items.map((i) => (i.status === 'open' ? { ...i, status: 'closed', basis: 'the resort is closed today' } : i));
  },

  /** The states only have a time for their last change, so the daily report counts too. */
  sourceChangedAt(raw) {
    const { lifts, slopes, report } = readFeed(raw);
    return [...[...lifts, ...slopes].map((i) => i.state.updatedAt), report?.publishedAt].filter((t) => !!t).sort().at(-1);
  },
} satisfies StatusAdapter;

export default adapter;
