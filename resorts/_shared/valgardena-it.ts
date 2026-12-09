import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// The Val Gardena tourism board's "open lifts" page lists every lift of the Sella Ronda valleys, not just Val
// Gardena's, grouped under sector captions (div.row.row-caption): "Selva - Dantercepies", ..., "Alpe di Siusi",
// "Canazei - Belvedere", ..., "Corvara", ..., "Arabba", "Marmolada". dolomitisuperski.com is Cloudflare-blocked
// for our user agent, so Val Gardena and Arabba both read their lifts from here (one shared request per run).
// https://www.valgardena.it/en/winter-holidays-dolomites/slopes-ski-lifts/open-lifts/
//
// Lift row: div.row with .col.state (span.icon-check = open, span.icon-cross = closed), .col.number (lift number),
// .col.type and .col.name (<b>Name</b> then the lift type). The "Sellaronda" caption heads a per-type summary
// ("Gondola 35 (Tot. 36)") whose rows have no number; those are skipped.
// Lift numbers repeat across valleys, so they go to raw_status, not source_id (ref matching is resort-wide).
// Hours: .openingtimes holds an inline script that writes them:
//   var time = parseInt("08:30"); if (time) { document.write("<b>08:30 - 16:30</b>"); }

const OPENING_TIMES = /if \(time\) \{\s*document\.write\("<b>([^"<]*)<\/b>"\)/;

export function valgardenaStatus(classes: string): ItemStatus {
  if (/\bicon-check\b/.test(classes)) return 'open';
  if (/\bicon-cross\b/.test(classes)) return 'closed';
  return 'unknown';
}

/** Lifts under the given sector captions; throws (prefixed with resortId) if any of them is missing. */
export function parseValgardenaLifts(html: string | undefined, sectors: string[], resortId: string): SourceItem[] {
  if (!html) throw new Error(`${resortId}: missing "lifts" response`);
  const $ = cheerio.load(html);
  const wanted = new Set(sectors);
  const seen = new Set<string>();
  const items: SourceItem[] = [];
  let sector = '';
  $('div.row').each((_, el) => {
    const $el = $(el);
    if ($el.hasClass('row-caption')) {
      sector = $el.text().replace(/\s+/g, ' ').trim();
      if (wanted.has(sector)) seen.add(sector);
      return;
    }
    if (!wanted.has(sector) || $el.hasClass('row-header')) return;
    const number = $el.children('.col.number').text().trim();
    const name = $el.children('.col.name').find('b').first().text().replace(/\s+/g, ' ').trim();
    if (!number || !name) return;
    const classes = $el.children('.col.state').find('[class*="icon-"]').first().attr('class') ?? '';
    const hours = parseTimeRange(OPENING_TIMES.exec($el.children('.openingtimes').html() ?? '')?.[1]);
    items.push({
      kind: 'lift',
      source_name: name,
      status: valgardenaStatus(classes),
      raw_status: `no. ${number}; ${classes}`,
      sector,
      ...(hours ? { hours } : {}),
    });
  });
  const missing = sectors.filter((s) => !seen.has(s));
  if (missing.length) throw new Error(`${resortId}: lift sector(s) ${missing.map((s) => `"${s}"`).join(', ')} not found on valgardena.it; page changed?`);
  return items;
}
