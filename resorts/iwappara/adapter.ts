import { load } from 'cheerio';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { clean, hoursOf, onlyFromToday, withStates } from '../_shared/japanese-pages.ts';

// Source: today's page on https://iwa-ppara.com/ (Japanese), "2026年12月29日の営業について". A new one appears at about 6:00. The
// front page links to it (follow_link), because its address can't be relied on: that of 2026-12-27 was /gelandecond/20271227/.
// In the evening, while the night lifts still run, the page is sometimes rewritten to be about the next day.

function page(raw: RawResponses) {
  if (!raw.official) throw new Error('iwappara: missing "official" response');
  return load(raw.official);
}

type Page = ReturnType<typeof page>;

const published = ($: Page) => $('.c-postTitle__date').attr('datetime')?.slice(0, 10);

/** The day the page is about. */
function dayOf($: Page): string | undefined {
  const m = /(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(clean($('.c-postTitle__ttl').text()));
  return m ? `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}` : published($);
}

/** The cells of the table under a heading, without its header row. */
const rows = ($: Page, heading: string) =>
  $('figure.wp-block-table')
    .filter((_, el) => clean($(el).find('h2').text()) === heading)
    .find('tr')
    .toArray()
    .slice(1)
    .map((tr) => $(tr).children('th, td').toArray().map((cell) => clean($(cell).text())));

function lift([name = '', text = '']: string[]): SourceItem {
  const base = { kind: 'lift' as const, source_name: name, raw_status: text };
  if (/運休|休止|見合わせ|CLOSED/i.test(text)) return { ...base, status: 'closed' };
  const hours = hoursOf(text);
  return hours ? { ...base, status: 'open', hours } : { ...base, status: 'unknown' };
}

const run = ([number, name = '', mark = '']: string[]): SourceItem => ({
  kind: 'run',
  source_name: name,
  source_id: number,
  status: /^[○〇◯]$/.test(mark) ? 'open' : /^[×✕]$/.test(mark) ? 'closed' : 'unknown',
  raw_status: mark,
});

const adapter: StatusAdapter = {
  parse(raw, _config, _failed, today) {
    const $ = page(raw);
    const items = [
      ...withStates(rows($, 'リフト運行状況').map(lift), 'iwappara: lifts'),
      ...withStates(rows($, 'コース状況').map(run), 'iwappara: courses'),
    ];
    const day = dayOf($);
    if (!day) throw new Error('iwappara: no date on the page');
    if (today && day > today) return items.map(({ hours: _, ...i }) => ({ ...i, status: 'unknown', basis: `the page is already about ${day}` }));
    return onlyFromToday(items, day, today);
  },

  sourceChangedAt: (raw) => published(page(raw)),
};

export default adapter;
