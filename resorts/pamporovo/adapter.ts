import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the lifts and slopes pages on pamporovo.me, an Angular site. Its <script id="vexai-state"> holds the API
// responses the page was rendered from; the one we read is the getContentList call for "lifts" or "slopes".
//   status 1 -> open, 0 -> closed, anything else -> unknown (the site's own "open" totals count the 1s)
// Titles are { "1": English, "2": Bulgarian }.

interface Entry {
  title?: Record<string, string>;
  status?: number;
  extendColumns?: { working_time?: string | null };
  nmclByCode?: Record<string, { value?: { name?: string } } | undefined>;
}

function entries(html: string | undefined, category: string): Entry[] {
  if (!html) throw new Error(`pamporovo: missing "${category}" response`);
  const json = cheerio.load(html)('script#vexai-state').text();
  if (!json) throw new Error(`pamporovo: no page state on the ${category} page`);
  const state = JSON.parse(json) as Record<string, { list?: Entry[]; body?: { list?: Entry[] } }>;
  const key = Object.keys(state).find((k) => k.includes('getContentList') && k.includes(`"category_code":"${category}"`));
  const list = key ? (state[key].list ?? state[key].body?.list) : undefined;
  if (!list?.length) throw new Error(`pamporovo: no ${category} in the page state`);
  return list;
}

function mapStatus(status: number | undefined): ItemStatus {
  return status === 1 ? 'open' : status === 0 ? 'closed' : 'unknown';
}

function read(html: string | undefined, category: string, kind: ItemKind): SourceItem[] {
  return entries(html, category).flatMap((e): SourceItem[] => {
    const source_name = (e.title?.['1'] ?? e.title?.['2'] ?? '').replace(/\s+/g, ' ').trim();
    if (!source_name) return [];
    const sector = e.nmclByCode?.zone?.value?.name;
    const hours = parseTimeRange(e.extendColumns?.working_time);
    return [{
      kind, source_name, status: mapStatus(e.status), raw_status: String(e.status),
      ...(sector ? { sector } : {}), ...(hours ? { hours } : {}),
    }];
  });
}

const adapter: StatusAdapter = {
  parse: (raw) => [...read(raw.slopes, 'slopes', 'run'), ...read(raw.lifts, 'lifts', 'lift')],
};

export default adapter;
