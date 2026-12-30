// SkiStar's ski areas (Sälen, Vemdalen, Åre, Trysil). The "Weather & slopes" page of each, e.g.
// https://www.skistar.com/en/ski-destinations/salen/winter-in-salen/weather-slopes/, loads one HTML fragment per area,
// …/weather-slopes/<area>/SimpleView/, with a list of lifts and a list of slopes:
//   <div class="… lpvliftlistblock"> … <li class="c-lpv-list__item …">
//     <button data-fn-modal-template-data='{ "url": "/Lpv/PistMap?lang=en&amp;area=tandadalen&amp;item=l-111" }'>
//     … <div class="c-lpv-list__item-icon-text …">T14</div> … <div class="c-lpv-list__item-name">Solliften</div>
//     <div class="c-lpv-list__item-status c-lpv-list__item-status--is-open"><span>Open</span> <span>9:00 – 15:30</span></div>
// Items with a notice are listed twice, the first time under "Deviations".
//
// robots.txt allows these pages but not /api/lpv/ or /_publicapi/, so don't use those.
//
// Ids: SkiStar's own (l-111 for a lift, s-176 for a slope). The numbers start over in each area, so slope 1 can be four
// different runs. Names repeat between areas too, so check those by hand in matching.yaml.
import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { ItemKind, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const LISTS: Record<ItemKind, string> = { lift: '.lpvliftlistblock', run: '.lpvslopelistblock' };

/** The text and the colour have to agree. The site colours "Partially open" as open. */
function statusOf(text: string, classes: string): Pick<SourceItem, 'status' | 'basis'> {
  if (/^open\b/i.test(text) && classes.includes('--is-open')) return { status: 'open' };
  if (/^partially open\b/i.test(text) && classes.includes('--is-open')) return { status: 'open', basis: 'partly open' };
  if (/^closed\b/i.test(text) && classes.includes('--is-closed')) return { status: 'closed' };
  return { status: 'unknown' };
}

/** The lifts and runs in one area's fragment. */
export function areaItems(html: string, sector: string): SourceItem[] {
  const $ = cheerio.load(html);
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
  const seen = new Set<string>();
  return (Object.keys(LISTS) as ItemKind[]).flatMap((kind) =>
    $(`${LISTS[kind]} .c-lpv-list__item`).toArray().flatMap((el): SourceItem[] => {
      const name = clean($(el).find('.c-lpv-list__item-name').text());
      const id = /[?&]item=([\w-]+)/.exec($(el).find('[data-fn-modal-template-data]').attr('data-fn-modal-template-data') ?? '')?.[1];
      if (!name || (id && seen.has(id))) return [];
      if (id) seen.add(id);
      const state = $(el).find('.c-lpv-list__item-status').first();
      const text = clean(state.text());
      const hours = kind === 'lift' ? parseTimeRange(text) : undefined;
      return [{
        kind,
        source_name: name,
        ...(id ? { source_id: id } : {}),
        ...statusOf(text, state.attr('class') ?? ''),
        ...(text ? { raw_status: text } : {}),
        sector,
        ...(hours ? { hours } : {}),
      }];
    }),
  );
}

/** The adapter for a destination: the key of each area's source, and the area's name. */
export function skistarAdapter(areas: Record<string, string>) {
  return {
    parse(raw: RawResponses, config) {
      return Object.entries(areas).flatMap(([key, name]) => {
        if (!raw[key]) throw new Error(`${config.id}: missing "${key}" response`);
        const items = areaItems(raw[key], name);
        for (const kind of ['lift', 'run'] as const) {
          if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`${config.id}: no ${kind}s with a state in the "${key}" response`);
        }
        return items;
      });
    },
  } satisfies StatusAdapter;
}
