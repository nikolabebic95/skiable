import { load } from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, ItemKind, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.mdysresort.com/convert_main_slope_221207.asp, the resort's plan for the day. Every slope and lift
// has five boxes, one per session, that are marked when it's planned to run. It counts as open when one of the daytime
// sessions is marked; evening and midnight skiing are only a note.

const SECTIONS = { run: '#slope', lift: '#lift' } as const;
/** The sessions in the order of the boxes. The legend also has 주간, the whole day, which has no box. */
const DAYTIME = ['새벽', '오전', '오후'];
const SESSIONS = [...DAYTIME, '야간', '자정'];
/** The lifts that the page gives shorter hours for: "※ 스키곤도라, 하모니 이용시간 09:30 ~ 15:30" */
const SHORTER = ['곤도라', '하모니'];

/** OpenStreetMap's English names, where it has one; the page is only in Korean. */
const NAMES: Record<string, string> = {
  스피츠하단: 'Spieß Lowest',
  곤도라: 'Gondola',
  코러스: 'Chorus',
  하모니: 'Harmony',
  쌍쌍: 'Ssang Ssang',
  스쿨버스: 'School Bus',
  보트: 'Boat',
  요트: 'Yacht',
  크루저: 'Cruiser',
  무주익스프레스: 'Muju Express',
  라이너: 'Liner',
};

/** Without spaces, because the page writes the same name both ways ("이스턴하단", "이스턴 하단"). */
const nameOf = (s: string) => s.normalize('NFKC').replace(/\s+/g, '');

const hoursOf = (s: string | undefined): Hours | undefined => parseTimeRange(s?.replace('~', '-'));

const span = (list: Hours[]): Hours | undefined => (list.length ? { opens: list[0].opens, closes: list[list.length - 1].closes } : undefined);

function read($: ReturnType<typeof load>, kind: ItemKind, today: string | undefined): SourceItem[] {
  const section = $(SECTIONS[kind]);
  const date = /\d{4}-\d{2}-\d{2}/.exec(section.find('.day_txt').first().text())?.[0];
  if (!date) throw new Error(`muju: no date for the ${kind}s`);
  const legend = section.find('.date li').toArray().map((li) => $(li).text().trim());
  const times = SESSIONS.map((s) => hoursOf(legend.find((l) => l.startsWith(s))));
  const shorter = hoursOf(/하모니 이용시간 ([\d:~ ]+)/.exec($('.caution3').text())?.[1]);

  const items = section
    .find('.course_list > ul > li')
    .toArray()
    .map((li): SourceItem => {
      const korean = $(li).children('p').toArray().map((p) => nameOf($(p).text())).find((n) => n) ?? '';
      const boxes = $(li).find('.color_check > li').toArray().map((b) => $(b).hasClass('on'));
      const planned = SESSIONS.filter((_, i) => boxes[i]);
      const item = { kind, source_name: NAMES[korean] ?? korean, raw_status: planned.join(' ') };
      if (!korean || boxes.length !== SESSIONS.length) throw new Error(`muju: unexpected entry "${korean}" with ${boxes.length} sessions`);
      if (today && date !== today) return { ...item, status: 'unknown', basis: `the page is about ${date}` };

      const open = planned.some((s) => DAYTIME.includes(s));
      const hoursIn = (daytime: boolean) => span(times.filter((t, i): t is Hours => !!t && boxes[i] && i < DAYTIME.length === daytime));
      const day = shorter && SHORTER.includes(korean) ? shorter : hoursIn(true);
      const evening = hoursIn(false);
      return {
        ...item,
        status: open ? 'open' : 'closed',
        basis: "the resort's plan for today",
        ...(open && day ? { hours: { ...day, ...(evening ? { note: `night skiing ${evening.opens}–${evening.closes}` } : {}) } } : {}),
      };
    });
  if (!items.length) throw new Error(`muju: no ${kind}s on the page`);
  return items;
}

const adapter = {
  parse(raw, _config, _failed, today) {
    if (!raw.official) throw new Error('muju: missing "official" response');
    const $ = load(raw.official);
    return [...read($, 'run', today), ...read($, 'lift', today)];
  },
} satisfies StatusAdapter;

export default adapter as StatusAdapter;
