import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';

// Source: https://skiloveland.com/trail-lift-report/. One table of trails per lift, with the lift's state in its
// heading ("Lift 2 - OPEN", "Lift 7 -OPEN") and each trail's as an icon. The page has no date, and says it "is not
// updated for daily closures/holds due to weather/mechanical issues", so every status says so as its basis.

const BASIS = "the resort's daily report, not updated for weather or mechanical holds";

/** Each is three runs, and nothing says which of the map's lines is which. */
const CHUTES = [/^South Chutes?( # \d)?$/, /^North Chutes?( # \d)?$/];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readStatus(state: string): ItemStatus {
  const s = state.toLowerCase();
  return s === 'open' || s === 'closed' ? s : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('loveland: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    const add = (kind: SourceItem['kind'], name: string, state: string, sector?: string) => {
      const status = readStatus(state);
      // The carpet and Lift 7 serve the same trails, so both of their tables list them.
      if (items.some((i) => i.kind === kind && i.source_name === name && i.status === status)) return;
      items.push({ kind, source_name: name, status, raw_status: state, basis: BASIS, ...(sector ? { sector } : {}) });
    };
    $('h2.tablepress-table-name').each((_, h2) => {
      const heading = clean($(h2).text());
      const [, lift, state] = /^(.+?)\s*[-–]\s*(.*)$/.exec(heading) ?? ['', heading, ''];
      add('lift', lift, state);
      $(`table[aria-labelledby="${$(h2).attr('id')}"] tr`).each((_, tr) => {
        const name = clean($(tr).find('td.column-3').text());
        const icon = $(tr).find('td.column-2 img').attr('src') ?? '';
        if (name) add('run', name, /icon_(\w+)\.png/.exec(icon)?.[1] ?? '', lift);
      });
    });
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`loveland: no ${kind}s on the page`);
    }
    for (const chutes of CHUTES) unknownWhenDifferent(items.filter((i) => i.kind === 'run' && chutes.test(i.source_name)));
    return items;
  },
};

export default adapter;
