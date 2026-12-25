import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseDate, parseTime } from '../../scripts/lib/hours.ts';

// Source: https://www.mountwashington.ca/the-mountain/snow-report/. A list of lifts and a list of trails per area, each
// row with its state as a pill. The page's styles also have a "hold" and a "groomed" pill; neither was in use when this
// was written, so they'd be read as unknown until someone sees what they mean.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function page(raw: Record<string, string>): string {
  if (!raw.official) throw new Error('mountwashington: missing "official" response');
  return raw.official;
}

function readStatus(state: string): ItemStatus {
  const s = state.toLowerCase();
  return s === 'open' || s === 'closed' ? s : 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = cheerio.load(page(raw));
    const items: SourceItem[] = [];
    for (const [kind, list] of [['lift', 'lifts'], ['run', 'trails']] as const) {
      $(`.pgri-clist--${list} .pgri-clist__row`).each((_, row) => {
        const name = clean($(row).find('.pgri-clist__name').clone().children().remove().end().text());
        const state = clean($(row).find('.pgri-clist__pill').text());
        const status = readStatus(state);
        // The Boomerang Quad is listed twice; the resort's own count has it once.
        if (items.some((i) => i.kind === kind && i.source_name === name && i.status === status)) return;
        const sector = clean($(row).prevAll('.pgri-clist__area').first().text());
        items.push({ kind, source_name: name, status, raw_status: state, ...(sector ? { sector } : {}) });
      });
      if (!items.some((i) => i.kind === kind)) throw new Error(`mountwashington: no ${kind}s on the page`);
    }
    return items;
  },

  /** "Updated December 25, 2026 7:32 am", under the resort's own counts. */
  sourceChangedAt(raw) {
    const text = clean(cheerio.load(page(raw))('.pgri-conditions__updated').first().text());
    const m = /^Updated ([a-z]+) (\d{1,2}), (\d{4}) (.+)$/i.exec(text);
    const date = m && parseDate(`${m[2]} ${m[1]} ${m[3]}`);
    const time = m && parseTime(m[4]);
    return date && time ? `${date}T${time}:00` : undefined;
  },
};

export default adapter;
