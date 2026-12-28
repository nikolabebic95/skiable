import * as cheerio from 'cheerio';
import type { HoursPeriod, ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// The conditions page is filled by a script with a list per side of the mountain, for the day and for night skiing:
//   …getElementById('trails-north-day-element-msa').innerHTML= '<div class="trail-column-row">
//     <div class="trail-name-list">La Quanik</div><div class="trail-open"><img title="OUVERT" src="…/open.svg"/></div>…</div>'
//   …getElementById('lifts-day-element-msa').innerHTML= '<div class="lift-column-row-element"><div class="lift-name-element">
//     L\'Express du Nord</div><div class="lift-open-element"><img src="…/open.svg"></div><div class="lift-time-element2">Ferm. 15h</div></div>'
// (The same site belongs to the owner of Fernie and Kimberley, but this script differs from theirs in resorts/_shared/rcr.ts.)
const LISTS: { id: string; kind: ItemKind; sector?: string }[] = [
  { id: 'trails-day-element-msa', kind: 'run', sector: 'Versant sud' },
  { id: 'trails-north-day-element-msa', kind: 'run', sector: 'Versant nord' },
  { id: 'trails-west-day-element-msa', kind: 'run', sector: 'Versant ouest' },
  { id: 'lifts-day-element-msa', kind: 'lift' },
];
const NIGHT_LISTS: Record<ItemKind, string> = { run: 'trails-night-element-msa', lift: 'lifts-night-element-msa' };
const STATES: Record<string, ItemStatus> = { open: 'open', closed: 'closed' };

interface Row {
  name: string;
  state: string;
  time: string;
}

function script(raw: RawResponses): string {
  if (!raw.official) throw new Error('montsainteanne: missing "official" response');
  return raw.official;
}

/** The rows the script puts in an element. */
function rows(js: string, id: string): Row[] {
  const html = new RegExp(String.raw`getElementById\('${id}'\)\.innerHTML\s*=\s*'([^'\\]*(?:\\.[^'\\]*)*)'`, 's').exec(js)?.[1];
  if (html === undefined) throw new Error(`montsainteanne: no ${id} in the conditions`);
  const $ = cheerio.load(html.replace(/\\(.)/gs, '$1'));
  return $('.trail-column-row, .lift-column-row-element')
    .toArray()
    .map((row) => ({
      name: $(row).find('.trail-name-list, .lift-name-element').text().replace(/\s+/g, ' ').trim(),
      state: /([\w-]+)\.\w+$/.exec($(row).find('.trail-open img, .lift-open-element img').attr('src') ?? '')?.[1] ?? '',
      time: $(row).find('.lift-time-element2').text().trim(),
    }))
    .filter((r) => r.name);
}

const pad = (n: string) => n.padStart(2, '0');

/** "2026-12-28 9:19", in local time. */
function updated(js: string): string | undefined {
  const m = /getElementById\('lastupdate'\)\.innerHTML\s*=\s*unescape\("(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})/.exec(js);
  return m ? `${m[1]}T${pad(m[2])}:${m[3]}:00` : undefined;
}

/** "8 h 30", "16 h" or "15h30". */
const TIME = String.raw`(\d{1,2})\s*h(?:\s*(\d{2}))?`;
const hhmm = (h: string, min = '00') => `${pad(h)}:${min}`;

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** The season's calendar: a box per month with a cell per day, "8 h 30 - 16 h" or "Fermé". */
function calendar(html: string): HoursPeriod[] {
  const $ = cheerio.load(html);
  const range = new RegExp(String.raw`^${TIME}\s*[-–]\s*${TIME}$`);
  return $('.msa-month')
    .toArray()
    .flatMap((box) => {
      const [name, year] = $(box).find('h3').text().trim().toLowerCase().split(/\s+/);
      const month = MONTHS.indexOf(name) + 1;
      if (!month || !/^\d{4}$/.test(year ?? '')) return [];
      return $(box)
        .find('.jour')
        .toArray()
        .flatMap((cell) => {
          const m = range.exec($(cell).find('span').text().trim());
          if (!m) return [];
          const day = `${year}-${pad(String(month))}-${pad($(cell).find('strong').text().trim())}`;
          return [{ from: day, to: day, opens: hhmm(m[1], m[2]), closes: hhmm(m[3], m[4]) }];
        });
    });
}

export default {
  parse(raw) {
    const js = script(raw);
    const items: SourceItem[] = [];
    for (const { id, kind, sector } of LISTS) {
      // Night skiing has a list of its own; a run that is open for either is open.
      const atNight = new Map(rows(js, NIGHT_LISTS[kind]).map((r) => [r.name, r.state]));
      for (const { name, state } of rows(js, id)) {
        const shown = atNight.get(name) === 'open' ? 'open' : state;
        items.push({ kind, source_name: name, status: STATES[shown] ?? 'unknown', raw_status: shown, ...(sector ? { sector } : {}) });
      }
    }
    for (const kind of ['run', 'lift']) if (!items.some((i) => i.kind === kind)) throw new Error(`montsainteanne: no ${kind}s in the conditions`);
    return items;
  },

  /** The calendar's hours, and the lifts that close earlier than the rest on the day of the report. */
  hours(raw) {
    const days = raw.hours ? calendar(raw.hours) : [];
    const js = script(raw);
    const today = days.find((d) => d.from === updated(js)?.slice(0, 10));
    if (!today) return days;
    const early = rows(js, 'lifts-day-element-msa').flatMap(({ name, time }): HoursPeriod[] => {
      const m = new RegExp(String.raw`^Ferm\.\s*${TIME}$`).exec(time);
      const closes = m && hhmm(m[1], m[2]);
      return closes && closes > today.opens ? [{ ...today, closes, item: name }] : [];
    });
    return [...days, ...early];
  },

  sourceChangedAt: (raw) => updated(script(raw)),
} satisfies StatusAdapter;
