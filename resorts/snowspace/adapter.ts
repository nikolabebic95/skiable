import * as cheerio from 'cheerio';
import { isRun, parseSkiAmade } from '../_shared/skiamade.ts';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: "Offene Lifte" on snow-space.com, with a "Lifte" and a "Pisten" table for Flachau, Wagrain and St. Johann, and
// then for Flachauwinkl-Kleinarl and Zauchensee, which are other ski areas. The tables don't say whose they are, so ours
// are recognised by a lift in the "Lifte" table; the "Pisten" table after it is the same area's. In a row:
//   .lift-status--open|closed, name, type (.slope-type--blue|red|black|skiroute), ...
// Entries without a type (snowparks, timed tracks, uphill touring routes, WAGRAINi's Winterwelt) aren't runs.
//
// The page leaves out Hahnbaum in St. Johann and the red run of 36 Talabfahrt Alpendorf (it only has the blue one), so
// those come from Ski amadé's St. Johann pages.

const AREAS: Record<string, string> = { Achterjet: 'Flachau', 'Rote 8er Gondel 1': 'Wagrain', 'Alpendorf Gondelbahn': 'St. Johann' };
const HAHNBAUM = /Hahnbaum|Hetzenbichl/;
const TALABFAHRT = '36 Talabfahrt Alpendorf';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.status) throw new Error('snowspace: missing "status" response');
    const $ = cheerio.load(raw.status);
    const items: SourceItem[] = [];
    const found = new Set<string>();
    let sector: string | undefined;
    $('h2').each((_, h2) => {
      const heading = clean($(h2).text());
      if (heading !== 'Lifte' && heading !== 'Pisten') return;
      const rows = $(h2).nextAll('.lift-table').first().find('.lift-table-row').toArray().map((row) => {
        const state = /lift-status--(\w+)/.exec($(row).find('.lift-status').attr('class') ?? '')?.[1] ?? '';
        const status: ItemStatus = state === 'open' || state === 'closed' ? state : 'unknown';
        const type = /slope-type--(\w+)/.exec($(row).find('.lift-table-slope-type').attr('class') ?? '')?.[1];
        return { name: clean($(row).children('div').eq(1).text()), type, status, raw_status: state };
      });
      if (heading === 'Lifte') {
        sector = rows.map((r) => AREAS[r.name]).find(Boolean);
        if (!sector) return;
        for (const { name, status, raw_status } of rows) items.push({ kind: 'lift', source_name: name, status, raw_status, sector });
      } else if (sector) {
        for (const { name, type, status, raw_status } of rows) {
          if (!type) continue;
          // Two runs are listed twice, as a blue and as a red one.
          const twice = rows.some((r) => r.name === name && r.type !== type);
          items.push({ kind: 'run', source_name: twice ? `${name} (${type})` : name, status, raw_status, sector });
          found.add(sector);
        }
      }
    });
    if (found.size !== 3) throw new Error('snowspace: Flachau, Wagrain or St. Johann not found; page changed?');

    for (const kind of ['lift', 'run'] as const) {
      const key = `stjohann-${kind}s`;
      for (const f of parseSkiAmade(raw[key], `snowspace: ${key}`)) {
        const red36 = kind === 'run' && f.name === TALABFAHRT && f.type === 'medium' && !items.some((i) => i.source_name === `${TALABFAHRT} (red)`);
        if (!red36 && (!HAHNBAUM.test(f.name) || (kind === 'run' && !isRun(f)))) continue;
        items.push({
          kind, source_name: red36 ? `${f.name} (red)` : f.name, status: f.status, raw_status: f.raw_status,
          sector: red36 ? 'St. Johann' : 'Hahnbaum', ...(f.hours ? { hours: f.hours } : {}),
        });
      }
    }
    return items;
  },
};

export default adapter;
