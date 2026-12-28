// The course pages of Prince Snow Resorts, https://www.princehotels.co.jp/ski/<slug>/winter/coursemap/ (Shizukuishi, Naeba,
// Kagura, …): a tab with every course and one with every lift, each with a picture for its state. The pages don't say
// when a state was last changed.
import * as cheerio from 'cheerio';
import { parseTime, parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

type State = { status: ItemStatus; basis?: string };
/** By picture: ski_status_open_02.png beside an item, without the number in the legend. "part" is 一部滑走可 (partly
 *  skiable) for a course and 準備 (being prepared) for a lift. */
const STATES: Record<ItemKind, Record<string, State>> = {
  run: { open: { status: 'open' }, part: { status: 'open', basis: 'partly open' }, close: { status: 'closed' } },
  lift: { open: { status: 'open' }, part: { status: 'closed', basis: 'being prepared to open' }, close: { status: 'closed' } },
};
const TABS: Record<ItemKind, string> = { run: '.course-tab-cont', lift: '.lift-tab-cont' };

/** NFKC because letters, digits and brackets are full-width in some names and plain in others. */
const clean = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

/** "8:30A.M.〜3:20P.M.", also with slips like "9:00A.M..〜" and "3:20P.M". */
function hoursOf(text: string): Hours | undefined {
  const s = text.replace(/([ap])\.?m\b\.*/gi, '$1m').replace(/[〜~～]/g, '-');
  const ranges = (/営業時間(.*?)(?:種類|$)/.exec(s)?.[1] ?? '').split('/').flatMap((part) => parseTimeRange(part) ?? []);
  if (!ranges.length) return undefined;
  const [first, last] = [ranges[0], ranges[ranges.length - 1]];
  const weekdays = parseTime(/平日は([^)]*)/.exec(s)?.[1]);
  const lastUp = parseTime(/上り最終\D{0,5}(\d.*)/.exec(s)?.[1]);
  const note = ranges.length > 1 ? `closed ${first.closes}–${last.opens}` : weekdays ? `until ${weekdays} on weekdays` : undefined;
  return { opens: first.opens, closes: last.closes, ...(lastUp ? { last_ascent: lastUp } : {}), ...(note ? { note } : {}) };
}

function read(html: string, kind: ItemKind, prefix: string): SourceItem[] {
  const $ = cheerio.load(html);
  return $(`${TABS[kind]} .cont > a > .body, ${TABS[kind]} .cont > .body`)
    .toArray()
    .map((body) => {
      const top = $(body).children('.top');
      const box = clean(top.find('.name .num').text());
      const name = clean(top.find('.name').contents().not('.num').text());
      // The piste map's code is in the number box or, where that only counts the rows, at the start of the name.
      const code = kind === 'lift' || /^[A-Z]/.test(box) ? box : /^[A-Z]{1,2}\d+/.exec(name)?.[0];
      const picture = /ski_status_([a-z]+)/.exec(top.find('.status img').attr('src') ?? '')?.[1] ?? '';
      const area = clean($(body).closest('.cf').prevAll('h3').first().text());
      const hours = kind === 'lift' ? hoursOf(clean($(body).children('.data, .note').text())) : undefined;
      return {
        kind,
        source_name: name,
        ...(code ? { source_id: prefix + code } : {}),
        ...(STATES[kind][picture] ?? { status: 'unknown' as const }),
        raw_status: picture,
        // Where a resort isn't divided into areas, the heading is just "list of courses".
        ...(area && area !== 'コース一覧' ? { sector: area } : {}),
        ...(hours ? { hours } : {}),
      };
    });
}

/** The adapter for a resort whose course pages have these source keys. With several, their codes repeat, so each code gets
 *  its page's key in front: "kagura A1". */
export function princeAdapter(keys: string[] = ['official']) {
  return {
    parse(raw, config) {
      return keys.flatMap((key) =>
        (['run', 'lift'] as const).flatMap((kind) => {
          if (!raw[key]) throw new Error(`${config.id}: missing "${key}" response`);
          const items = read(raw[key], kind, keys.length > 1 ? `${key} ` : '');
          if (!items.some((i) => i.status !== 'unknown')) throw new Error(`${config.id}: no ${kind}s with a state on the "${key}" page`);
          return items;
        }),
      );
    },
  } satisfies StatusAdapter;
}
