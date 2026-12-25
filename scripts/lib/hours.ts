// Operating hours: parsing the many ways sources write them, and picking the ones that apply on a day.
import type { Hours, HoursConfig, HoursPeriod, SourceItem } from './types.ts';

// A clock time with minutes ("8:30", "08.30", "4:00 pm", "3:30 p.m."), not part of a date like "04.12.2026".
const TIME = String.raw`(?<![\d.:])(\d{1,2})[:.](\d{2})(?![.:]?\d)(?:\s*([ap])\.?\s?m\b\.?)?`;
const RANGE = new RegExp(`${TIME}\\s*(?:-|–|—|do|bis|to|until)\\s*${TIME}`, 'i');
const ONE = new RegExp(TIME, 'i');

function hhmm(h: string, m: string, ampm?: string): string | undefined {
  let hour = Number(h);
  const min = Number(m);
  if (ampm) {
    const pm = ampm.toLowerCase() === 'p';
    if (hour > 12) return undefined;
    if (pm && hour < 12) hour += 12;
    if (!pm && hour === 12) hour = 0;
  }
  if (hour > 24 || min > 59) return undefined;
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** The first clock time in `s` as "HH:MM", e.g. "last ascent 3:30 p.m." -> "15:30". */
export function parseTime(s: string | undefined | null): string | undefined {
  const m = ONE.exec(s ?? '');
  return m ? hhmm(m[1], m[2], m[3]) : undefined;
}

/**
 * The first time range in `s`: "08:30 - 16:00", "09:00–16:00", "9:00 am – 4:00 pm", "8.30 am - 5.00 pm",
 * "09:00 do 15:30", "7:55-16:30 Uhr". Undefined when there is none, or it doesn't run forwards.
 */
export function parseTimeRange(s: string | undefined | null): Hours | undefined {
  const m = RANGE.exec(s ?? '');
  if (!m) return undefined;
  const opens = hhmm(m[1], m[2], m[3]);
  const closes = hhmm(m[4], m[5], m[6]);
  if (!opens || !closes || opens >= closes) return undefined;
  return { opens, closes };
}

/** Widest of several hours: earliest opening, latest closing (e.g. a run served by several lifts). */
export function widest(list: (Hours | undefined)[]): Hours | undefined {
  const hs = list.filter((h): h is Hours => !!h);
  if (!hs.length) return undefined;
  return {
    opens: hs.reduce((a, h) => (h.opens < a ? h.opens : a), hs[0].opens),
    closes: hs.reduce((a, h) => (h.closes > a ? h.closes : a), hs[0].closes),
  };
}

function covers(p: Pick<HoursPeriod, 'from' | 'to'>, date: string): boolean {
  return !(p.from && date < p.from) && !(p.to && date > p.to);
}

/** Resort/sector periods that apply on `date` (YYYY-MM-DD), stripped of their dates. A later period for the same
 *  sector wins. Item-specific periods are left to applyItemHours. */
export function hoursOn(periods: HoursPeriod[], date: string): (Hours & { sector?: string })[] {
  const bySector = new Map<string, Hours & { sector?: string }>();
  for (const { from, to, item, ...h } of periods) {
    if (item || !covers({ from, to }, date)) continue;
    bySector.set(h.sector ?? '', h);
  }
  return [...bySector.values()];
}

/** Gives items without hours of their own the item-specific periods that apply on `date`, matched by name (word by
 *  word, see hoursLookup: "Millennium-Express" covers "Millennium-Express Sektion I") or id. */
export function applyItemHours(items: SourceItem[], periods: HoursPeriod[], date: string): void {
  const today: [string, Hours][] = [];
  for (const { from, to, item, sector: _sector, ...h } of periods) {
    if (item && covers({ from, to }, date)) today.push([item, h]);
  }
  if (!today.length) return;
  const lookup = hoursLookup(today);
  const byId = new Map(today.map(([n, h]) => [n.toLowerCase(), h]));
  for (const it of items) {
    if (it.hours) continue;
    const h = (it.source_id ? byId.get(it.source_id.toLowerCase()) : undefined) ?? lookup(it.source_name);
    if (h) it.hours = h;
  }
}

/** Resort hours from the items' own hours: lifts first (runs only when no lift has any). */
export function derivedHours(items: SourceItem[]): Hours | undefined {
  const lifts = items.filter((i) => i.kind === 'lift' && i.hours);
  return widest((lifts.length ? lifts : items).map((i) => i.hours));
}

function tokens(name: string): string[] {
  return name.toLowerCase().replace(/[-–/]/g, ' ').split(/\s+/).filter(Boolean);
}

/**
 * Looks up a lift's hours in a separately published hours list whose names differ a little from the status feed's:
 * "A Kanzelbahn I" (leading lift letter) vs "Kanzelbahn I Annenheim" (village suffix), "Wörthersee 6er Family Jet"
 * vs "Wörthersee 6er-Family-Jet". An exact name wins; otherwise one name's words must all appear in the other's.
 */
export function hoursLookup(table: [string, Hours][]): (name: string) => Hours | undefined {
  const rows = table.map(([n, h]) => ({ key: tokens(n), h }));
  return (name) => {
    let key = tokens(name);
    if (key.length > 1 && /^[a-z]$/.test(key[0])) key = key.slice(1);
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((t, i) => t === b[i]);
    const within = (a: string[], b: string[]) => a.every((t) => b.includes(t));
    return (rows.find((r) => same(r.key, key)) ?? rows.find((r) => within(key, r.key) || within(r.key, key)))?.h;
  };
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  januar: 1, jänner: 1, februar: 2, märz: 3, mai: 5, juni: 6, juli: 7, oktober: 10, dezember: 12,
};

/** "4 Dec 2026", "11 December 2026", "04.12.2026" -> "2026-12-04"; the year may come from `fallbackYear`. */
export function parseDate(s: string, fallbackYear?: number): string | undefined {
  const pad = (n: number) => String(n).padStart(2, '0');
  let m = /(\d{1,2})\.(\d{1,2})\.(\d{4})?/.exec(s);
  if (m) {
    const y = m[3] ? Number(m[3]) : fallbackYear;
    return y ? `${y}-${pad(Number(m[2]))}-${pad(Number(m[1]))}` : undefined;
  }
  m = /(\d{1,2})\.?\s+([a-zä]+)\.?(?:\s+(\d{4}))?/i.exec(s);
  if (!m) return undefined;
  const month = MONTHS[m[2].toLowerCase()] ?? MONTHS[m[2].toLowerCase().slice(0, 3)];
  const y = m[3] ? Number(m[3]) : fallbackYear;
  return month && y ? `${y}-${pad(month)}-${pad(Number(m[1]))}` : undefined;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One dated hours line: "4 Dec 2026 – 28 Feb 2027: 9:00 am – 4:00 pm", "1 Mar – 4 Apr 2027: 8:30 am – 4:00 pm"
 * (the first date takes the second's year, or the year before if that would run backwards), or a single day
 * "Lift operations on 24 Dec 2026: 9:00 am – 3:00 pm".
 */
export function parseDatedHours(line: string): HoursPeriod | undefined {
  const m = /^(.*?):\s+(.*)$/.exec(line.replace(/\s+/g, ' ').trim());
  if (!m) return undefined;
  const h = parseTimeRange(m[2]);
  if (!h) return undefined;
  const parts = m[1].split(/\s+[–—-]\s+/);
  if (parts.length === 2) {
    const to = parseDate(parts[1]);
    if (!to) return undefined;
    const year = Number(to.slice(0, 4));
    let from = parseDate(parts[0], year);
    if (from && from > to) from = parseDate(parts[0], year - 1);
    return from ? { ...h, from, to } : undefined;
  }
  const day = parseDate(m[1]);
  return day ? { ...h, from: day, to: day } : undefined;
}
const HHMM = /^([01]\d|2[0-4]):[0-5]\d$/;

/** Checks resort.yaml `hours:`; YAML turns unquoted dates into Date objects, so they are normalised back to strings. */
export function validateHoursConfig(h: HoursConfig, where: string): HoursConfig {
  if (!h?.source?.name || !h.source.url || !h.periods?.length) throw new Error(`${where}: hours needs source.name, source.url and periods`);
  for (const p of h.periods) {
    for (const k of ['from', 'to'] as const) {
      const v = p[k] as unknown;
      if (v instanceof Date) p[k] = v.toISOString().slice(0, 10);
      if (p[k] !== undefined && !DATE.test(String(p[k]))) throw new Error(`${where}: hours period ${k} "${p[k]}" is not YYYY-MM-DD`);
    }
    for (const k of ['opens', 'closes', 'last_ascent'] as const) {
      if ((k !== 'last_ascent' || p[k] !== undefined) && !HHMM.test(String(p[k]))) throw new Error(`${where}: hours period ${k} "${p[k]}" is not HH:MM`);
    }
    if (p.opens >= p.closes) throw new Error(`${where}: hours period ${p.opens}-${p.closes} doesn't run forwards`);
  }
  return h;
}

/** A source's own update time in ms; one without an offset is in the resort's timezone. NaN when it isn't a time. */
export function sourceTime(time: string, timeZone: string): number {
  if (/(Z|[+-]\d{2}:\d{2})$/.test(time)) return Date.parse(time);
  const asUtc = Date.parse(`${time}Z`);
  if (Number.isNaN(asUtc)) return NaN;
  const offset = Date.parse(`${new Date(asUtc).toLocaleString('sv-SE', { timeZone }).replace(' ', 'T')}Z`) - Math.floor(asUtc / 1000) * 1000;
  return asUtc - offset;
}
