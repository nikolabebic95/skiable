import * as cheerio from 'cheerio';
import { parseDate, parseTimeRange } from '../../scripts/lib/hours.ts';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.marbachegg.ch/de/bahnen/anlagen. A block per lift and run with its state in the class, under a heading
// per kind. A lift's block has its name, then the day and hours when it's open; a run's has its area ("Marbachegg"), then its
// name and letter ("Mittelpiste F") and its length.

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses) {
  if (!raw.official) throw new Error('marbachegg: missing "official" response');
  const $ = cheerio.load(raw.official);
  $('br').replaceWith('\n');
  return $;
}

const kindOf = (heading: string): SourceItem['kind'] | undefined =>
  heading.includes('Skilifte') ? 'lift' : heading === 'Pisten' ? 'run' : undefined;

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw);
    const items: SourceItem[] = [];
    let kind: SourceItem['kind'] | undefined;
    $('h4, .unit--articleOperationalStatus').each((_, el) => {
      if (el.tagName === 'h4') {
        kind = kindOf(clean($(el).text()));
        return;
      }
      if (!kind) return;
      const lines = $(el).find('.operationalStatusDescription').text().split('\n').map(clean).filter(Boolean);
      const state = /unitOperationalStatus--(\w+)/.exec($(el).attr('class') ?? '')?.[1] ?? '';
      const base = { status: state === 'open' || state === 'closed' ? state : 'unknown', raw_status: state } as const;
      if (kind === 'lift') {
        const hours = lines.map(parseTimeRange).find(Boolean);
        items.push({ kind, source_name: clean($(el).find('.operationalStatusName').text()), ...base, ...(hours ? { hours } : {}) });
      } else {
        const m = /^(.+?) ([A-Z])$/.exec(lines[0] ?? '');
        items.push({ kind, source_id: m?.[2], source_name: m?.[1] ?? lines[0] ?? clean($(el).find('.operationalStatusName').text()), ...base });
      }
    });
    for (const k of ['lift', 'run'] as const) {
      if (!items.some((i) => i.kind === k)) throw new Error(`marbachegg: no ${k}s on the page`);
    }
    return items;
  },

  /** What's open has the day it's open on ("Montag 28. Dezember 2026"); there is no other time on the page. */
  sourceChangedAt(raw) {
    const days = load(raw)('.unitOperationalStatus--open .operationalStatusDescription').toArray().flatMap((el) => {
      const day = /\d{1,2}\. \S+ \d{4}/.exec(clean(cheerio.load(el).text()));
      return (day && parseDate(day[0])) ?? [];
    });
    return days.length ? `${days.sort().at(-1)}T00:00:00` : undefined;
  },
};

export default adapter;
