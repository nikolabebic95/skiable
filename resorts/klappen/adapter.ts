import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.klappen.se/klappen-idag/, with a section per <h3>: Pister (slopes), Liftar (lifts), Offpist and
// Skidvägar (ski-in/ski-out roads), and cross-country, which is left out.
// State: the text of the status icon, "Öppna" -> open, "Stängda" -> closed, anything else -> unknown. A slope that is
// only partly open counts as open.
// The two lines of a double lift share a letter, so lifts have no source_id.

const SECTIONS: Record<string, ItemKind> = { Pister: 'run', Liftar: 'lift', Offpist: 'run', Skidvägar: 'run' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(text: string): ItemStatus {
  if (text === 'Öppna') return 'open';
  if (text === 'Stängda') return 'closed';
  return 'unknown';
}

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('klappen: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const section of $('.facility-category').toArray().map((el) => $(el))) {
      const sector = clean(section.find('h3').first().text());
      const kind = SECTIONS[sector];
      if (!kind) continue;
      for (const row of section.find('.facility-row').toArray().map((el) => $(el))) {
        const name = clean(row.find('.facility-text p').first().text());
        const state = row.find('img.facility-status').attr('alt') ?? '';
        if (!name) throw new Error(`klappen: row without a name in "${sector}"`);
        const item: SourceItem = { kind, source_name: name, status: mapStatus(state), raw_status: state, sector };
        const id = clean(row.find('.marking-text').first().text());
        if (kind === 'run' && id) item.source_id = id;
        items.push(item);
      }
    }
    const count = (sector: string) => items.filter((i) => i.sector === sector).length;
    if (!count('Pister') || !count('Liftar')) throw new Error(`klappen: unrecognised page structure (${items.length} rows)`);
    return items;
  },

  // "Uppdaterat: 2026-12-28 07:16"
  sourceChangedAt(raw) {
    const m = /Uppdaterat:\s*(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/.exec(raw.official ?? '');
    return m ? `${m[1]}T${m[2]}:00` : undefined;
  },
};

export default adapter;
