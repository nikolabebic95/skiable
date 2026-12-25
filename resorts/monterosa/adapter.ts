import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: one snow report per village, e.g. https://monterosaski.eu/en/snow-report/gressoney-lt (server-rendered).
// table.responsive-table with a "Lift" heading: tr.accordion__item__title with "21 - SANTANNA-BETTAFORCA" and the state;
// the one with a "Slope" heading: name, piste code (B1), state. "last update: Fri, 12/25/2026 - 17:00" (month first).
//
// Status mapping: Open -> open, Closed -> closed, anything else -> unknown. That includes "Evaluating" (not decided yet)
// and "Open reserved" (open only to clubs or for training, not to the public).
//
// Piste codes are the ones in OpenStreetMap, so they are the source_id, except codes used for several rows (G3, Skialp).
// Lift numbers are not: OpenStreetMap has other numbers for the same lifts, so it would match the wrong ones.
//
// The two halves of the Fun Slope (B8, B9) are one way on the map, so both are unknown when they disagree.

const VILLAGES = { champoluc: 'Champoluc', gressoney: 'Gressoney-La-Trinité', alagna: 'Alagna' };
const STATUS: Record<string, ItemStatus> = { Open: 'open', Closed: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>, key: string) {
  if (!raw[key]) throw new Error(`monterosa: missing raw response "${key}"`);
  return cheerio.load(raw[key]);
}

function village(raw: Record<string, string>, key: string, sector: string): SourceItem[] {
  const $ = page(raw, key);
  const table = (title: string) => $('table.responsive-table')
    .filter((_, t) => clean($(t).children('thead').find('th').first().text()) === title);
  const state = (td: string) => ({ status: STATUS[td] ?? ('unknown' as const), raw_status: td, sector });

  const lifts = table('Lift').find('tr.accordion__item__title').toArray().map((tr): SourceItem => {
    const cells = $(tr).children('td').toArray().map((td) => clean($(td).text()));
    return { kind: 'lift', source_name: cells[0].replace(/^\d+\s*-\s*/, ''), ...state(cells[1]) };
  });
  const runs = table('Slope').children('tbody').children('tr').toArray().map((tr): SourceItem => {
    const cells = $(tr).children('td').toArray().map((td) => clean($(td).text()));
    return { kind: 'run', source_name: cells[0], ...(cells[1] ? { source_id: cells[1] } : {}), ...state(cells[2]) };
  });
  if (!lifts.length || !runs.length) {
    throw new Error(`monterosa: unrecognised structure of "${key}" (parsed ${lifts.length} lifts, ${runs.length} runs)`);
  }
  return [...lifts, ...runs];
}

const adapter: StatusAdapter = {
  parse(raw) {
    const items = Object.entries(VILLAGES).flatMap(([key, sector]) => village(raw, key, sector));
        const funSlope = items.filter((i) => i.source_id === 'B8' || i.source_id === 'B9');
        if (new Set(funSlope.map((i) => i.status)).size > 1) for (const i of funSlope) i.status = 'unknown';
    return items.map(({ source_id, ...item }) =>
      source_id && items.filter((i) => i.source_id === source_id).length === 1 ? { ...item, source_id } : item);
  },
  /** The villages are updated separately; the oldest one says whether any of them has stopped. */
  sourceChangedAt(raw) {
    const times = Object.keys(VILLAGES).map((key) => {
      const m = /last update\s*:\s*\w+, (\d{2})\/(\d{2})\/(\d{4}) - (\d{2}:\d{2})/i.exec(clean(page(raw, key)('body').text()));
      return m && `${m[3]}-${m[1]}-${m[2]}T${m[4]}:00`;
    });
    return times.every((t) => t !== null) ? times.sort()[0] : undefined;
  },
};

export default adapter;
