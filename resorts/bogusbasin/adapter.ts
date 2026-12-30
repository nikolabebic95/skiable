import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://bogusbasin.org/your-mountain/trails-grooming/. The lifts, each with its trails, are JSON in an
// attribute of the page. A trail served by several lifts is listed under each of them, with the same id.
// The resort leaves terrain parks and uphill routes out of its totals (doNotCountInTotals). The parks are kept here.

interface Trail {
  id: number;
  title: string;
  openingStatus: string;
  doNotCountInTotals?: boolean;
  trailType?: string;
  lastModified?: string;
}
interface Lift extends Trail {
  liftType: string;
  trails: Trail[];
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readLifts(html: string | undefined): Lift[] {
  if (!html) throw new Error('bogusbasin: missing "official" response');
  const json = cheerio.load(html)('x-filterable-lift-trail-status').attr('data-data');
  if (!json) throw new Error('bogusbasin: no lift and trail data on the page');
  return (JSON.parse(json) as { lifts: Lift[] }).lifts;
}

function readStatus(state: string): ItemStatus {
  if (state === 'OPEN') return 'open';
  if (state === 'CLOSED') return 'closed';
  return 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    const items: SourceItem[] = [];
    const seen = new Set<number>();
    const add = (kind: SourceItem['kind'], t: Trail, sector?: string) => {
      if ((t.doNotCountInTotals && t.trailType !== 'SNOWPARK') || seen.has(t.id)) return;
      seen.add(t.id);
      items.push({ kind, source_name: clean(t.title), status: readStatus(t.openingStatus), raw_status: t.openingStatus, ...(sector ? { sector } : {}) });
    };
    for (const lift of readLifts(raw.official)) {
      if (lift.liftType === 'UNDEF') continue; // "Terrain Parks" and "Uphill Access Routes", headings rather than lifts
      add('lift', lift);
      for (const trail of lift.trails) add('run', trail, clean(lift.title));
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`bogusbasin: no ${kind}s on the page`);
    }
    return items;
  },

  /** The latest edit of a lift or trail ("Dec. 25th, 6:06 AM"). It has no year, so it's the one closest to the page's own
   *  dateModified, which is older. */
  sourceChangedAt(raw) {
    const page = Date.parse(/"dateModified":"([^"]+)"/.exec(raw.official ?? '')?.[1] ?? '');
    if (Number.isNaN(page)) return undefined;
    const year = new Date(page).getUTCFullYear();
    const times = readLifts(raw.official)
      .flatMap((l) => [l, ...l.trails])
      .flatMap(({ lastModified }) => {
        const m = /^([a-z]{3})[a-z]*\.? (\d{1,2})[a-z]{2}, (\d{1,2}:\d{2} [AP]M)$/i.exec(lastModified ?? '');
        if (!m) return [];
        const candidates = [year - 1, year, year + 1].map((y) => Date.parse(`${m[1]} ${m[2]} ${y} ${m[3]} UTC`));
        return [candidates.reduce((a, b) => (Math.abs(b - page) < Math.abs(a - page) ? b : a))];
      })
      .filter((t) => !Number.isNaN(t));
    return times.length ? new Date(Math.max(...times)).toISOString().slice(0, 19) : undefined;
  },
};

export default adapter;
