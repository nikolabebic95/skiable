import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://trillevallen.se/liftar-pister-leder-och-vader-i-trillevallen/, with a list of lifts and one of slopes:
//   <li class="outdoor-row"> <img class="outdoor-status-icon" src="…/check.svg" alt="Öppen">
//     <span class="outdoor-name">Illerliften</span> <div class="outdoor-comment">Öppen till mellanavstig</div>
// check.svg -> open, x-mark.svg -> closed, anything else -> unknown. A lift that only runs to its middle station has a
// comment and counts as open, as in the page's own total. The ski trails and hiking paths are left out.

const GROUPS: [cls: string, kind: ItemKind][] = [
  ['outdoor-group-lifts', 'lift'],
  ['outdoor-group-pistes', 'run'],
];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(icon: string): ItemStatus {
  if (icon === 'check.svg') return 'open';
  if (icon === 'x-mark.svg') return 'closed';
  return 'unknown';
}

export default {
  parse(raw) {
    if (!raw.official) throw new Error('trillevallen: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    return GROUPS.flatMap(([cls, kind]) => {
      const items = $(`.${cls} .outdoor-row`)
        .toArray()
        .map((el): SourceItem => {
          const icon = ($(el).find('.outdoor-status-icon').attr('src') ?? '').split('/').pop()!;
          const comment = clean($(el).find('.outdoor-comment').text());
          return {
            kind,
            source_name: clean($(el).find('.outdoor-name').text()),
            status: mapStatus(icon),
            raw_status: comment ? `${icon} (${comment})` : icon,
          };
        })
        .filter((i) => i.source_name);
      if (!items.some((i) => i.status !== 'unknown')) throw new Error(`trillevallen: nothing with a state in "${cls}"`);
      return items;
    });
  },
} satisfies StatusAdapter;
