import * as cheerio from 'cheerio';
import { parseDate, parseTimeRange, sourceTime } from '../../scripts/lib/hours.ts';
import type { HoursPeriod, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.graechen.ch/de/Info-Service/Lifte. A list per kind, each item with its letter or number, its name and
// a state written out for screen readers.

const KINDS: Record<string, SourceItem['kind']> = { Anlage: 'lift', Skipiste: 'run' };
const STATES: Record<string, ItemStatus> = { Geöffnet: 'open', Geschlossen: 'closed', 'In Vorbereitung': 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses) {
  if (!raw.official) throw new Error('graechen: missing "official" response');
  return cheerio.load(raw.official);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw);
    const items: SourceItem[] = [];
    $('.accordion-item').each((_, group) => {
      const kind = KINDS[clean($(group).find('.facility-accordion__title').first().text())];
      if (!kind) return;
      $(group).find('.facility-item').each((_, el) => {
        const name = clean($(el).find('.facility-item__title-text').text());
        const state = clean($(el).find('.facility-item__state .visually-hidden').text());
        if (!name) return;
        const id = clean($(el).find('.facility-item__title-decorator').text());
        items.push({ kind, source_id: id || undefined, source_name: name, status: STATES[state] ?? 'unknown', raw_status: state });
      });
    });
    for (const kind of ['lift', 'run'] as const) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`graechen: no ${kind}s on the page`);
    }
    // Both sections of the Bärgji lift are "C", which wouldn't tell them apart.
    const twice = (i: SourceItem) => items.some((j) => j !== i && j.kind === i.kind && j.source_id === i.source_id);
    return items.map((i) => (i.source_id && twice(i) ? { ...i, source_id: undefined } : i));
  },

  /** "Letzte Änderung: 28.12.2026 22:31:15 Uhr" */
  updatedAt(raw, config) {
    const m = /Letzte Änderung: (\d{2})\.(\d{2})\.(\d{4}) (\d{2}:\d{2}:\d{2})/.exec(clean(load(raw)('.facility-accordion__legend-info').text()));
    if (!m) throw new Error('graechen: no update time on the page');
    return new Date(sourceTime(`${m[3]}-${m[2]}-${m[1]}T${m[4]}`, config.timezone));
  },

  /** "Winter: 12.12.2026 - 04.04.2027", then "12.12. - 29.01.: 08.30 - 16.30 Uhr" for each part of it. */
  hours(raw) {
    const text = clean(load(raw)('.facility-info__text').append(' ').text());
    const start = parseDate(/Winter: ([\d.]+)/.exec(text)?.[1] ?? '');
    if (!start) return [];
    const year = Number(start.slice(0, 4));
    const inSeason = (s: string) => {
      const date = parseDate(s, year)!;
      return date < start ? parseDate(s, year + 1)! : date;
    };
    return [...text.matchAll(/(\d{2}\.\d{2}\.) - (\d{2}\.\d{2}\.): (\d{2}\.\d{2} - \d{2}\.\d{2}) Uhr/g)].flatMap((m): HoursPeriod[] => {
      const h = parseTimeRange(m[3]);
      return h ? [{ ...h, from: inSeason(m[1]), to: inSeason(m[2]) }] : [];
    });
  },
};

export default adapter;
