import * as cheerio from 'cheerio';
import { snowReportTime } from '../_shared/myswitzerland.ts';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.gruesch-danusa.ch/pistenbericht. A table per kind, under a heading with its counts; restaurants and other
// activities have tables too. The page has no date, so the tourism board's report supplies it.

const KINDS: [RegExp, SourceItem['kind']][] = [[/^Anlagen/, 'lift'], [/^Pisten/, 'run']];
/** Listed among the pistes, but parks and fun lines rather than runs. */
const PARK = /^(Funpark|Geisterbahn|Ski- und Boardercross)/;
const STATES: Record<string, SourceItem['status']> = { Offen: 'open', Geschlossen: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('grueschdanusa: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    $('h5').each((_, h5) => {
      const kind = KINDS.find(([heading]) => heading.test(clean($(h5).text())))?.[1];
      if (!kind) return;
      $(h5).next('.accordion-content').find('td.title').each((_, td) => {
        const name = clean($(td).text());
        if (PARK.test(name)) return;
        const state = $(td).next('td').attr('title') ?? '';
        items.push({ kind, source_name: name, status: STATES[state] ?? 'unknown', raw_status: state });
      });
    });
    for (const kind of ['lift', 'run'] as const) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`grueschdanusa: no ${kind}s on the page`);
    }
    // The map has three of the four practice carpets, without names.
    unknownWhenDifferent(items.filter((i) => i.source_name.startsWith('Förderband')));
    return items;
  },

  sourceChangedAt: (raw) => snowReportTime(raw.report),
};

export default adapter;