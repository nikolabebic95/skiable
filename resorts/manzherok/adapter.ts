import * as cheerio from 'cheerio';
import { parseTime, parseTimeRange } from '../../scripts/lib/hours.ts';
import type { Hours, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the resort's public Telegram page, https://t.me/s/manzherok_resort. Every morning at 9:00 it posts what is open
// that day ("28 декабря вас ждут:"): each lift, its hours, and the runs from it, marked with their colour. Then the same
// for evening skiing. It never says what's closed, so what the list doesn't name gets no status.

const RUN = /^(?:🟢|🔵|🔴|⚫|🤩)\uFE0F?\s*(.+)$/u;
const LIFT = /Канатн(?:ая|ые) дорог[аи] «([^»]+)»(.*)$/;
const DAY = /(\d{1,2}) ([а-я]+) вас ждут/i;
const MONTHS: Record<string, string> = {
  января: 'January', февраля: 'February', марта: 'March', апреля: 'April', мая: 'May', июня: 'June',
  июля: 'July', августа: 'August', сентября: 'September', октября: 'October', ноября: 'November', декабря: 'December',
};

/** The latest daily list on the page. */
function latestList(raw: RawResponses): { lines: string[]; postedAt: Date; day: string } {
  if (!raw.telegram) throw new Error('manzherok: missing "telegram" response');
  const $ = cheerio.load(raw.telegram);
  $('br').replaceWith('\n');
  for (const post of $('.tgme_widget_message').toArray().reverse()) {
    const text = $(post).find('.js-message_text').first().text();
    const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim());
    const day = DAY.exec(text.replace(/\s+/g, ' '));
    if (!day || !lines.some((l) => LIFT.test(l))) continue;
    const postedAt = new Date($(post).find('time[datetime]').attr('datetime') ?? '');
    if (Number.isNaN(postedAt.getTime())) throw new Error('manzherok: the daily list has no time');
    return { lines, postedAt, day: `${day[1]} ${MONTHS[day[2].toLowerCase()] ?? day[2]}` };
  }
  throw new Error('manzherok: no daily list on the page');
}

/** One heading can cover several lifts: "Канатные дороги «Легенда» 390 • 610 • 1000". */
function liftNames(line: string): string[] | undefined {
  if (/Траволатор/.test(line)) return ['Траволатор'];
  const m = LIFT.exec(line);
  if (!m) return undefined;
  const sections = m[2].match(/\d+/g);
  return sections ? sections.map((s) => `${m[1]} ${s}`) : [m[1]];
}

const adapter: StatusAdapter = {
  parse(raw) {
    const { lines, day } = latestList(raw);
    const items = new Map<string, SourceItem>();
    let evening = false;
    let lifts: string[] = [];
    let hours: Hours | undefined;

    const add = (kind: SourceItem['kind'], name: string, h: Hours) => {
      const key = `${kind}:${name}`;
      const known = items.get(key);
      if (evening && known) known.hours!.note = `and ${h.opens}–${h.closes}`;
      else items.set(key, { kind, source_name: name, status: 'open', basis: `on the resort's list for ${day}`, hours: { ...h } });
    };

    for (const line of lines) {
      if (/Парк приключений/.test(line)) break; // from here on it's the amusement park, prices and the weather
      if (/ВЕЧЕРНЕЕ КАТАНИЕ/i.test(line)) evening = true;
      const heading = liftNames(line);
      if (heading) {
        lifts = heading;
        hours = undefined;
      } else if (/^\d{1,2}:\d{2}\s*[-–—]/.test(line)) {
        // Чуйский тракт has its hours for walkers first, then for skiers.
        hours = parseTimeRange(line);
        if (hours) for (const name of lifts) add('lift', name, hours);
      } else if (hours) {
        const run = RUN.exec(line)?.[1];
        if (!run) continue;
        const from = /\s*\(с (\d{1,2}:\d{2})\)/.exec(run);
        add('run', from ? run.replace(from[0], '').trim() : run, { ...hours, opens: parseTime(from?.[1]) ?? hours.opens });
      }
    }
    for (const kind of ['lift', 'run']) {
      if (![...items.values()].some((i) => i.kind === kind)) throw new Error(`manzherok: no ${kind}s in the daily list`);
    }
    return [...items.values()];
  },

  updatedAt: (raw) => latestList(raw).postedAt,
};

export default adapter;
