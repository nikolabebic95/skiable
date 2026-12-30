import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the "Geöffnete Anlagen" pages of the small Stubai ski areas on the tourist office's website, which is also their own
// (Schlick 2000, Elferbahnen, Serlesbahnen): https://www.stubai.at/skigebiete/<area>/<area>-live/geoeffnete-anlagen/
// Server-rendered; each list is a div.infrastructures-content__item with the class lift, slope or skiroute (others: huts,
// toboggan runs, snow parks, ...) and a table whose rows are: status icon, type or number, name, ...
//
// Status mapping (the page's own legend): fa-check -> open; fa-xmark (closed) and fa-tilde (in preparation) -> closed;
// anything else -> unknown

const LISTS: [string, ItemKind][] = [['slope', 'run'], ['skiroute', 'run'], ['lift', 'lift']];
/** "1b - Panorama - Abfahrt Talschluss", "2 Waldrasteck". */
const NUMBERED = /^(\d{1,2}[a-z]?)\s*(?:-\s*|\s)(?=\D)/i;

function mapStatus(icon: string): ItemStatus {
  if (/\bfa-check\b/.test(icon)) return 'open';
  return /\bfa-(xmark|tilde)\b/.test(icon) ? 'closed' : 'unknown';
}

/** `runs: false` is for an area whose page lists no pistes. */
export function stubaiTourismAdapter({ runs = true }: { runs?: boolean } = {}): StatusAdapter {
  return {
    parse(raw, config) {
      if (!raw.official) throw new Error(`${config.id}: missing "official" response`);
      const $ = cheerio.load(raw.official);
      const items: SourceItem[] = [];
      for (const [list, kind] of LISTS) {
        $(`.infrastructures-content__item.${list} table.contenttable--status tbody tr`).each((_, tr) => {
          const cells = $(tr).children('td');
          const source_name = cells.eq(2).text().replace(/\s+/g, ' ').trim();
          if (!source_name) return;
          const icon = cells.eq(0).find('i').attr('class') ?? '';
          const number = kind === 'run' ? NUMBERED.exec(source_name)?.[1] : undefined;
          items.push({ kind, source_name, ...(number ? { source_id: number } : {}), status: mapStatus(icon), raw_status: icon });
        });
      }
      for (const kind of runs ? (['lift', 'run'] as const) : (['lift'] as const)) {
        if (!items.some((i) => i.kind === kind)) throw new Error(`${config.id}: no ${kind}s on the page; page structure changed?`);
      }
      return items;
    },
  };
}
