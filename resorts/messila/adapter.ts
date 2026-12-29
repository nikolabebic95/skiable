import { load } from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the slope table on the resort's website. It gives only the type of each slope's lift, and how many lifts are open
// in total, not which ones, so the lifts have no status.

const STATES: Record<string, SourceItem['status']> = { avoinna: 'open', suljettu: 'closed' };
const text = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw.rinteet);
    const table = $('table').filter((_, t) => /^rinne$/i.test(text($(t).find('tr').first().children().first().text()))).first();
    const items = table.find('tr').slice(1).get().map((row): SourceItem => {
      const [name, state] = $(row).children().get().map((c) => text($(c).text()));
      return { kind: 'run', source_name: name, status: STATES[state?.toLowerCase()] ?? 'unknown', raw_status: state };
    });
    if (!items.length) throw new Error('messila: no slope table on the page');
    return items;
  },
  // Rows like "ma 28.12." and "10:00-20:00". They have no year, so only today's is used.
  hours(raw, _config, today) {
    if (!today) return [];
    const $ = load(raw.rinteet);
    const [, month, day] = today.split('-').map(Number);
    for (const row of $('tr').get()) {
      const [date, hours] = $(row).children().get().map((c) => text($(c).text()));
      const m = /^(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/.exec(hours ?? '');
      if (m && new RegExp(`^[a-z]{2} ${day}\\.${month}\\.`).test(date)) return [{ from: today, to: today, opens: m[1], closes: m[2] }];
    }
    return [];
  },
};

export default adapter;
