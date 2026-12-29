import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://serena.fi/hiihtokeskus/rinteet-hissit/, a table kept by hand that names only what is open:
//   Rinteitä avoinna | 2 / 9 rinnettä avoinna: 3a, B.
//   Hissejä avoinna  | 2 / 7 hissiä avoinna: 2, B
// So everything else is closed, but only when the names add up to the number; otherwise the states are unknown. The page's
// head says when it was last saved: <meta property="article:modified_time" content="2026-12-28T07:38:26+00:00" />.
//
// The hours (optional) are on another page: "ti-pe klo 16:00-20:30", "la-su klo 11:00-19:00", "ma suljettu" (closed), and
// after "Poikkeavat aukioloajat" the days that differ: "ma-ke 28.-30.12. klo 11:00-19:00", "Ma 1.3. suljettu".

const SLOPES = ['1', '2', '3a', '3b', '4a', '4b', 'A', 'B', 'C'].map((id) => ({ id, name: `Rinne ${id}` }));
const LIFTS = [
  ...['1', '2', '3', '4'].map((id) => ({ id, name: `Ankkurihissi ${id}` })),
  { id: 'A', name: 'Sompahissi A' },
  { id: 'B', name: 'Mattohissi B' },
  { id: 'C', name: 'Naruhissi C' },
];

const WEEKDAYS = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];
const EXCEPTION = /(\d{1,2})\.(?:(\d{1,2})\.)?(?:\s*-\s*(\d{1,2})\.(\d{1,2})\.)?(?:\d{4}|\d{2})?\s+(klo\s+[\d:.]+\s*-\s*[\d:.]+|suljettu)/g;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readRow(kind: ItemKind, text: string, all: { id: string; name: string }[]): SourceItem[] {
  const m = /(\d+)\s*\/\s*(\d+)[^:]*:?(.*)$/.exec(text);
  if (!m) throw new Error(`serena: no number of open ${kind}s in "${text}"`);
  const [open, total] = [Number(m[1]), Number(m[2])];
  const named = new Set(m[3].split(/[\s,.&]+|\bja\b/).filter(Boolean).map((n) => n.toLowerCase()));
  const known = total === all.length && named.size === open && [...named].every((n) => all.some((i) => i.id.toLowerCase() === n));
  const state = (id: string): ItemStatus => {
    if (total === all.length && open === total) return 'open';
    return !known ? 'unknown' : named.has(id.toLowerCase()) ? 'open' : 'closed';
  };
  return all.map(({ id, name }) => ({ kind, source_id: id, source_name: name, status: state(id), raw_status: text }));
}

const adapter = {
  parse(raw) {
    if (!raw.official) throw new Error('serena: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const row = (label: string) => {
      const cell = $('td').filter((_, el) => clean($(el).text()) === label).next('td');
      if (!cell.length) throw new Error(`serena: unrecognised page structure (no row "${label}")`);
      return clean(cell.text());
    };
    return [...readRow('run', row('Rinteitä avoinna'), SLOPES), ...readRow('lift', row('Hissejä avoinna'), LIFTS)];
  },

  sourceChangedAt(raw) {
    return cheerio.load(raw.official)('meta[property="article:modified_time"]').attr('content');
  },

  hours(raw, _config, today) {
    if (!raw.hours || !today) return [];
    const $ = cheerio.load(raw.hours);
    $('br').replaceWith(' ');
    const text = (label: string) =>
      clean($('td').filter((_, el) => clean($(el).text()) === label).next('td').text()).replace(/–/g, '-').toLowerCase();
    const monthDay = (day: string, month: string) => Number(month) * 100 + Number(day);
    const now = monthDay(today.slice(8), today.slice(5, 7));
    for (const [, day, month, toDay, toMonth, hours] of text('Poikkeavat aukioloajat').matchAll(EXCEPTION)) {
      if (!month && !toMonth) continue;
      const from = monthDay(day, month ?? toMonth);
      if (now >= from && now <= (toDay ? monthDay(toDay, toMonth) : from)) return [parseTimeRange(hours) ?? []].flat();
    }
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    // Monday first, so that "la-su" runs forwards
    const order = (name: string) => (WEEKDAYS.indexOf(name) + 6) % 7;
    for (const [, from, to, hours] of text('Normaalit aukioloajat').matchAll(/\b(ma|ti|ke|to|pe|la|su)(?:-(ma|ti|ke|to|pe|la|su))? klo ([\d:.]+\s*-\s*[\d:.]+)/g)) {
      const now = order(WEEKDAYS[weekday]);
      if (now >= order(from) && now <= order(to ?? from)) return [parseTimeRange(hours) ?? []].flat();
    }
    return [];
  },
} satisfies StatusAdapter;

export default adapter;
