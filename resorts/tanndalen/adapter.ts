import * as cheerio from 'cheerio';
import type { SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.tanndalen.com/paa-plats/liftstatus/, a box per lift:
//   <div class="bglight-blue …"><span><img …/> L1. Lången:</span> <i class='fal fa-times fa-lg has-text-danger'></i></div>
// with fa-check (open) or fa-times (closed). L are lifts, R moving carpets, S lifts that only run in bad weather.
// "Liftar uppdaterad: 2026-12-28 10:00:30" is below them. Open runs are only drawn on a picture, so the runs have no status.

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('tanndalen: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const box of $('.bglight-blue').toArray()) {
      const m = /^([LRS]\d+)\.\s*(.+?)\s*:?$/.exec($(box).find('span').first().text().replace(/\s+/g, ' ').trim());
      if (!m) continue;
      const icon = $(box).find('i').attr('class') ?? '';
      const status = /\bfa-check\b/.test(icon) ? 'open' : /\bfa-times\b/.test(icon) ? 'closed' : 'unknown';
      items.push({ kind: 'lift', source_id: m[1], source_name: m[2], status, raw_status: icon });
    }
    if (!items.length) throw new Error('tanndalen: unrecognised page structure (no lifts)');
    return items;
  },

  sourceChangedAt(raw) {
    return /Liftar uppdaterad: (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(raw.official)?.slice(1).join('T');
  },
};

export default adapter;
