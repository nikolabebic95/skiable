import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: "Romme idag" on the resort's website, with every run and lift. An open one has the class "open"; the page's
// stylesheet has no other state, so one without it is closed.

const MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const text = (s: string) => s.replace(/\s+/g, ' ').trim();

/** "28 december" as month and day. */
function monthDay(s: string): [month: number, day: number] | undefined {
  const m = /(\d{1,2}) ([a-z]+)/i.exec(s);
  const month = MONTHS.indexOf(m?.[2].toLowerCase() ?? '') + 1;
  return m && month ? [month, Number(m[1])] : undefined;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw.idag);
    const items = (['run', 'lift'] as const).flatMap((kind) =>
      $(kind === 'run' ? '#pistelist li' : '#liftlist li').get().map((li): SourceItem => ({
        kind,
        source_name: text($(li).find('.name').text()),
        source_id: text($(li).find('.d-flex > div').eq(1).text()) || undefined,
        status: $(li).hasClass('open') ? 'open' : 'closed',
        raw_status: $(li).attr('class'),
      })),
    );
    for (const kind of ['run', 'lift']) if (!items.some((i) => i.kind === kind)) throw new Error(`romme: no ${kind}s on the page`);
    const openTotal = [...$('.information-summary-text').text().matchAll(/: (\d+) av \d+/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    if (openTotal && !items.some((i) => i.status === 'open')) throw new Error('romme: the totals say some are open, but none is marked open');
    // Two runs share the number 30, so there only the name says which is which.
    return items.map((i) =>
      items.filter((x) => x.kind === i.kind && x.source_id === i.source_id).length > 1 ? { ...i, source_id: undefined } : i,
    );
  },
  sourceChangedAt(raw) {
    const updated = load(raw.idag)('.label-updated').first().text();
    const date = monthDay(updated);
    const time = /(\d{1,2}):(\d{2})/.exec(updated);
    return date && time ? inRecentYear(...date, Number(time[1]), Number(time[2])) : undefined;
  },
  hours(raw) {
    const $ = load(raw.idag);
    const date = monthDay($('.current-date').first().text());
    const m = /öppna\s+(\d{2}:\d{2}) - (\d{2}:\d{2})/.exec(text($('.opening-hours').first().text()));
    if (!date || !m) return [];
    const day = inRecentYear(...date, 0, 0).slice(0, 10);
    return [{ from: day, to: day, opens: m[1], closes: m[2] }];
  },
};

export default adapter;
