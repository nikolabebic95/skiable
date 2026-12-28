import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://www.davosklostersmountains.ch/en/mountains/winter/live-info/current-operating-infos (server-rendered),
// ?active=facilities for lifts and ?active=slopes for runs. One .accordion-item per mountain, one .data-row per lift or
// run with a .state-circle and the name.
//
// Status mapping (the .state-circle's class): is-open -> open, is-closed and is-in-preparation -> closed (not open to
// skiers), anything else -> unknown.
//
// Piste numbers repeat between the mountains ("6 Usser Isch" on Jakobshorn, "6 Wang" on Rinerhorn), so they aren't used as
// source_id. Run names are kept whole, or Rinerhorn's "3 Trainer | Kids park" would be the same as Madrisa's "3 Trainer".
//
// Lifts have "First / Final ascent 08:15 h - 16:00 h"; there is no separate closing time. Runs have no hours. The page
// doesn't say when it was updated.
//
// Pischa is left out: it is a freeride mountain with one cable car and no runs on the page.

const SKIPPED = 'Pischa';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(classes: string[]): ItemStatus {
  if (classes.includes('is-open')) return 'open';
  if (classes.includes('is-closed') || classes.includes('is-in-preparation')) return 'closed';
  return 'unknown';
}

function parsePage(html: string | undefined, key: string, kind: ItemKind): SourceItem[] {
  if (!html) throw new Error(`davosklosters: missing raw response "${key}"`);
  const $ = cheerio.load(html);
  const items = $('.accordion--live-infos .accordion-item').toArray().flatMap((area) => {
    const sector = clean($(area).find('.accordion-title').first().text());
    if (sector === SKIPPED) return [];
    return $(area).find('.data-row').toArray().map((row): SourceItem => {
      const name = clean($(row).find('p.font-bold').first().text());
      const classes = ($(row).find('.state-circle').first().attr('class') ?? '').split(/\s+/);
      const hours = kind === 'lift' ? parseTimeRange($(row).find('.text-md-end').text().replace(/(\d)\s*h\b/g, '$1')) : undefined;
      return {
        kind,
        source_name: kind === 'lift' ? name.replace(/\s*\|.*$/, '') : name,
        status: mapStatus(classes),
        raw_status: classes.filter((c) => c.startsWith('is-')).join(' '),
        sector,
        ...(hours ? { hours } : {}),
      };
    });
  });
  if (!items.length || items.some((i) => !i.source_name)) throw new Error(`davosklosters: unrecognised page structure in "${key}"`);
  return items;
}

const adapter: StatusAdapter = {
  parse: (raw) => [...parsePage(raw.lifts, 'lifts', 'lift'), ...parsePage(raw.slopes, 'slopes', 'run')],
};

export default adapter;
