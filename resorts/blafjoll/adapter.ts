import * as cheerio from 'cheerio';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import type { HoursPeriod, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://skidasvaedi.is/blafjoll/brekkur/, with a list per area:
//   <h4>Heimatorfa</h4><ul class="list-opnanir"><li leid="2" class="closed " desc="" …>Drottningin, 4 sæta</li>
//   <li leid="17" class="closed " desc="Skíðaleið" …>Kóngsgil</li> …
// Runs have desc="Skíðaleið"; the rest are lifts, a carousel, an airbag and a park. "hidden" ones aren't shown on the page,
// and "Gönguleiðir" are cross-country trails. "Uppfært" on the page is when it was built, not when a state changed.
//
// The usual hours are on the page too. Those around New Year were only in a post, so they're in resort.yaml.
const LAST_SPECIAL_DAY = '2027-01-01';
const SOUTH = 'Suðursvæði';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter = {
  parse(raw) {
    if (!raw.official) throw new Error('blafjoll: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const list of $('ul.list-opnanir').toArray()) {
      const area = clean($(list).prev('h4').text());
      if (area === 'Gönguleiðir') continue;
      for (const li of $(list).children('li').not('.hidden').toArray()) {
        const state = $(li).hasClass('open') ? 'open' : $(li).hasClass('closed') ? 'closed' : 'unknown';
        items.push({
          kind: $(li).attr('desc') === 'Skíðaleið' ? 'run' : 'lift',
          source_name: clean($(li).text()).replace(/, \d+ sæta$/, ''),
          status: state,
          raw_status: clean($(li).attr('class') ?? ''),
          sector: area,
        });
      }
    }
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (!lifts || !runs) throw new Error(`blafjoll: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    return items;
  },

  hours(raw, _config, today) {
    if (!today || today <= LAST_SPECIAL_DAY) return [];
    const $ = cheerio.load(raw.official);
    const of = (label: string) =>
      parseTimeRange($('.blafjoll_site.hours label').filter((_, el) => clean($(el).text()) === label).closest('p').find('.h').text());
    const weekend = [0, 6].includes(new Date(`${today}T00:00:00Z`).getUTCDay());
    const all = of(weekend ? 'Lau – sun' : 'Mán – fös');
    const south = weekend ? undefined : of(SOUTH);
    const periods: HoursPeriod[] = [];
    if (all) periods.push(all);
    if (south) periods.push({ ...south, sector: SOUTH });
    return periods;
  },
} satisfies StatusAdapter;

export default adapter;
