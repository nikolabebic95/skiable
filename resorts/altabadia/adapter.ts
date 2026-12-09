import * as cheerio from 'cheerio';
import { PAGE_SEPARATOR } from '../../scripts/lib/http.ts';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: the Alta Badia tourism board (https://www.altabadia.org/en/winter-holidays/ski-area/lifts-and-slopes).
//   page: the server-rendered page has the first 12 lifts (inside [data-content-uid="2518"]) and the first 12 slopes
//     ([data-content-uid="2520"]), plus a summary box "Open lifts 45 / 54".
//   lifts_more / slopes_more: the site's own "load more" POSTs, fetched page by page (see paginate in resort.yaml)
//     and joined with PAGE_SEPARATOR; each page is a bare run of <tr> rows.
// Row: tr.f_entity-element; svg.icon-checked-circle = open, svg.icon-not-checked-circle = closed; name in
//   .name-cell-inner. Lifts: [status, name, type, number, alert, season, hours]; slopes: [status, name,
//   difficulty (span.color-item blue/red/black + text), number, season]. Lift hours ("08:45 - 16:15") are read;
//   slopes publish none.
// Lift and slope numbers restart in each village (two lift 1s, two slope 1s), so they go to raw_status, not source_id.

function rowStatus(classes: string): ItemStatus {
  if (/\bicon-not-checked-circle\b/.test(classes)) return 'closed';
  if (/\bicon-checked-circle\b/.test(classes)) return 'open';
  return 'unknown';
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function parseRows($: cheerio.CheerioAPI, rows: cheerio.Cheerio<any>, kind: 'lift' | 'run'): SourceItem[] {
  const items: SourceItem[] = [];
  rows.each((_, el) => {
    const tds = $(el).children('td');
    const name = clean(tds.eq(1).find('.name-cell-inner').text());
    if (!name) return;
    const classes = tds.eq(0).find('svg').attr('class') ?? '';
    const detail = clean(tds.eq(2).text());
    const number = clean(tds.eq(3).text());
    const hours = kind === 'lift' ? parseTimeRange(clean(tds.eq(6).text())) : undefined;
    items.push({
      kind,
      source_name: name,
      status: rowStatus(classes),
      raw_status: [classes, detail, number && `no. ${number}`].filter(Boolean).join('; '),
      ...(hours ? { hours } : {}),
    });
  });
  return items;
}

function parseFragments(raw: string | undefined, kind: 'lift' | 'run'): SourceItem[] {
  if (raw === undefined) throw new Error(`altabadia: missing "${kind === 'lift' ? 'lifts_more' : 'slopes_more'}" response`);
  return raw.split(PAGE_SEPARATOR).flatMap((page) => {
    const $ = cheerio.load(`<table>${page}</table>`);
    return parseRows($, $('tr.f_entity-element'), kind);
  });
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.page) throw new Error('altabadia: missing "page" response');
    const $ = cheerio.load(raw.page);
    const lifts = [
      ...parseRows($, $('[data-content-uid="2518"] tr.f_entity-element'), 'lift'),
      ...parseFragments(raw.lifts_more, 'lift'),
    ];
    const runs = [
      ...parseRows($, $('[data-content-uid="2520"] tr.f_entity-element'), 'run'),
      ...parseFragments(raw.slopes_more, 'run'),
    ];
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`altabadia: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    }
    // The summary box states the lift total; a mismatch means paging broke (a missing or repeated page).
    const total = clean($('body').text()).match(/Open lifts (\d+) \/ (\d+)/);
    if (total && Number(total[2]) !== lifts.length) {
      throw new Error(`altabadia: parsed ${lifts.length} lifts but the page says ${total[2]}; paging changed?`);
    }
    return [...runs, ...lifts];
  },
};

export default adapter;
