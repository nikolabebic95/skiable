// The sites of Resorts of the Canadian Rockies (Fernie, Kimberley), which share a WordPress theme.
//   official: /refresh/refresh.php, the script behind the numbers in the site's header. It sets page elements, e.g.
//     getElementById('snowReportEasterStatus').innerHTML= "EASTER: <span …>OPEN</span> | <i …>Closes at 3:50pm</i> "
//     getElementById('snowReportCedarBowl').innerHTML= "<table class='bowlTblStatus'>…Closed…SNAKE RIDGE…</table>…"
//     Unlike the JSON files below, which a site may keep in its cache for hours, it is made for every request.
//   hours (optional): …/reportData/liftReport.json, for the lifts' hours only.
//   runs (optional): …/reportData/trailGroomReport.json, every run with its state. Not every resort keeps it up to date
//     (Fernie's was a year old), so check its Last-Modified. Without it, the runs are the terrain areas in `official`.
import * as cheerio from 'cheerio';
import { parseTime, sourceTime } from '../../scripts/lib/hours.ts';
import type { Hours, ItemStatus, RawResponses, ResortConfig, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

export interface RcrOptions {
  /** Lifts whose name in the hours file isn't the one in their element's id: { TimberExpress: 'TimberBowl' }. */
  hoursNames?: Record<string, string>;
  /** See StatusAdapter. */
  undatedPart?: string;
}

const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  // "Under assessment and may go Green or Red"; only green terrain is open to the public.
  'stand by': { status: 'closed', basis: 'on standby' },
};

/** A run list this much older than the snow report is a forgotten one, not today's. */
const RUNS_MAX_AGE_MS = 48 * 3_600_000;

interface RunList {
  saveDate?: string;
  [bowl: string]: string | { runs?: Record<string, { runNumber?: string; runName: string; runStatus: string }> } | undefined;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const stateOf = (s: string) => ({ ...(STATES[s.toLowerCase()] ?? { status: 'unknown' as const }), raw_status: s });

/** What the script puts into the page, by element id. */
function elements(raw: RawResponses, config: ResortConfig): Map<string, string> {
  if (!raw.official) throw new Error(`${config.id}: missing "official" response`);
  return new Map([...raw.official.matchAll(/getElementById\('([\w-]+)'\)\.innerHTML\s*=\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => [m[1], m[2]]));
}

/** "DECEMBER 28, 2026 | 10:21am" as local time. One without a time of day is only today's date, not when it was saved. */
function savedAt(s: string | undefined): string | undefined {
  const m = /([a-z]+ \d{1,2}, \d{4}) \| (.+)/i.exec(s ?? '');
  const day = m ? new Date(`${m[1]} UTC`) : undefined;
  const time = parseTime(m?.[2]);
  return day && !Number.isNaN(day.getTime()) && time ? `${day.toISOString().slice(0, 10)}T${time}:00` : undefined;
}

function runList(raw: RawResponses): { saved?: string; list: RunList } | undefined {
  if (!raw.runs) return undefined;
  const list = JSON.parse(raw.runs) as RunList;
  return { list, saved: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(list.saveDate ?? '') ? list.saveDate!.replace(' ', 'T') : undefined };
}

/** The adapter for a resort whose sources have the keys `official` and, where they are any use, `hours` and `runs`. */
export function rcrAdapter({ hoursNames = {}, undatedPart }: RcrOptions = {}) {
  function lifts(raw: RawResponses, page: Map<string, string>): SourceItem[] {
    const report = Object.fromEntries(
      Object.entries(raw.hours ? (JSON.parse(raw.hours) as Record<string, unknown>) : {}).map(([k, v]) => [k.toLowerCase(), v]),
    );
    const time = (which: string, lift: string) => {
      const v = report[`${which}time${(hoursNames[lift] ?? lift).toLowerCase()}`];
      return typeof v === 'string' ? parseTime(decodeURIComponent(v)) : undefined;
    };
    const hoursOf = (lift: string): Hours | undefined => {
      const opens = time('open', lift);
      const closes = time('close', lift);
      return opens && closes && opens < closes ? { opens, closes } : undefined;
    };
    return [...page].flatMap(([id, html]) => {
      const lift = /^snowReport(\w+)Status$/.exec(id)?.[1];
      const m = lift ? /^([^:|]+): ([^|]+)/.exec(clean(cheerio.load(html).text())) : null;
      if (!lift || !m) return [];
      const hours = hoursOf(lift);
      return [{ kind: 'lift' as const, source_name: clean(m[1]), ...stateOf(clean(m[2])), ...(hours ? { hours } : {}) }];
    });
  }

  function terrain(page: Map<string, string>): SourceItem[] {
    return [...page].flatMap(([id, html]) => {
      const $ = cheerio.load(html);
      const sector = id.replace(/^snowReport/, '').replace(/(?<=[a-z])(?=[A-Z])/g, ' ');
      return $('.bowlTblStatus tr')
        .toArray()
        .map((tr) => {
          const cells = $(tr).children('td');
          return { kind: 'run' as const, source_name: clean(cells.eq(1).text()), ...stateOf(clean(cells.eq(0).text())), sector };
        });
    });
  }

  function runs(raw: RawResponses, page: Map<string, string>, config: ResortConfig): SourceItem[] {
    const file = runList(raw);
    if (!file) return terrain(page);
    const report = savedAt(page.get('snowReportTH_SnowreportTodaySaveDate'));
    const forgotten =
      !file.saved || (!!report && sourceTime(report, config.timezone) - sourceTime(file.saved, config.timezone) > RUNS_MAX_AGE_MS);
    const found = Object.values(file.list).flatMap((bowl) => (bowl && typeof bowl === 'object' ? Object.values(bowl.runs ?? {}) : []));
    const number = (r: (typeof found)[number]) => clean(r.runNumber ?? '');
    return found.map((r) => {
      // The parts of a run share its number, so there it says nothing about which part is meant.
      const id = found.filter((o) => number(o) === number(r)).length === 1 ? number(r) : '';
      return {
        kind: 'run',
        source_name: clean(r.runName),
        ...(id ? { source_id: id } : {}),
        ...(forgotten ? { status: 'unknown', raw_status: r.runStatus, basis: `run list not updated since ${file.saved?.slice(0, 10) ?? 'an unknown day'}` } : stateOf(clean(r.runStatus))),
      };
    });
  }

  return {
    ...(undatedPart ? { undatedPart } : {}),

    parse(raw, config) {
      const page = elements(raw, config);
      const items = [...runs(raw, page, config), ...lifts(raw, page)];
      for (const kind of ['run', 'lift'] as const) {
        if (!items.some((i) => i.kind === kind)) throw new Error(`${config.id}: no ${kind}s in the report`);
      }
      return items;
    },

    /** The oldest of the parts, so that one part that is no longer updated gets noticed. */
    sourceChangedAt(raw, config) {
      const page = elements(raw, config);
      const file = runList(raw);
      return [
        savedAt(page.get('snowReportTH_SnowreportLiftsSaveDate')),
        file ? file.saved : savedAt(page.get('snowReportTH_SnowreportBowlsSaveDate')),
      ]
        .filter((t) => t !== undefined)
        .sort()[0];
    },
  } satisfies StatusAdapter;
}
