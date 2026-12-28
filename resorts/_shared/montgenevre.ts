// Montgenèvre's snow page, https://montgenevre.com/hiver/en-direct/infos-neige, which lists the whole Via Lattea /
// Montgenèvre ski area (server-rendered). The first .ws-digisnow-sectors-summary has a details.sector-details per sector,
// named in its summary, with a list of runs (li in .slopes: .difficulty V/B/R/N, .slope-name, .status) and one of lifts
// (li in .lifts). Later blocks with the same class are about other activities.
//
// Status mapping (text of .status): ouvert -> open, fermé and hors période (out of season) -> closed, else unknown.
//
// Runs are named by number and part ("99 blu", "11 alta"). ".last-update-value" is "28/12/26 15h24", local time.
import * as cheerio from 'cheerio';
import type { ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATUS: Record<string, ItemStatus> = { ouvert: 'open', fermé: 'closed', 'hors période': 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** `sectors` picks the sectors that belong to the resort: the title on the page -> the name to show. */
export function montgenevreAdapter(sectors: Record<string, string>): StatusAdapter {
  const page = (raw: RawResponses, id: string) => {
    if (!raw.official) throw new Error(`${id}: missing raw response "official"`);
    return cheerio.load(raw.official);
  };
  return {
    parse(raw, { id }) {
      const $ = page(raw, id);
      const blocks = $('.ws-digisnow-sectors-summary').first().children('details').toArray();
      return Object.entries(sectors).flatMap(([title, sector]) => {
        const block = blocks.filter((d) => clean($(d).children('summary').text()).replace('’', "'") === title);
        const lists = (['slopes', 'lifts'] as const).map((list) =>
          $(block).find(`.sector-section.${list} li`).toArray().map((li): SourceItem => {
            const raw_status = clean($(li).children('.status').text());
            return {
              kind: list === 'lifts' ? 'lift' : 'run',
              source_name: clean($(li).children(list === 'lifts' ? '.lift-name' : '.slope-name').text()),
              status: STATUS[raw_status.toLowerCase()] ?? 'unknown',
              raw_status,
              sector,
            };
          }));
        if (lists.some((l) => !l.length || l.some((i) => !i.source_name))) {
          throw new Error(`${id}: no runs or lifts for "${title}" on the page`);
        }
        return lists.flat();
      });
    },
    sourceChangedAt(raw, { id }) {
      const m = /^(\d{2})\/(\d{2})\/(\d{2}) (\d{1,2})h(\d{2})$/.exec(clean(page(raw, id)('.last-update-value').first().text()));
      return m ? `20${m[3]}-${m[2]}-${m[1]}T${m[4].padStart(2, '0')}:${m[5]}:00` : undefined;
    },
  };
}
