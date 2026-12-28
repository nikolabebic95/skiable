// Le Grand-Bornand: the opening list of legrandbornand.com (server-rendered). The first .woody-component-snowflake has the
// alpine sectors: a .snowflake-sector-single each, named in .sector-name, with a .sector-sub-header per list ("Pistes",
// "Remontées mécaniques") followed by ul.sector-content with an li.item per run or lift: .title, .horaires with the hours,
// and .status with the state as a second class. Later components are about other activities.
//
// Status mapping: open -> open; closed -> closed; prepare ("En préparation", not open yet, though the page's own totals
// count it as open) -> closed; else unknown.
import * as cheerio from 'cheerio';
import type { ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const STATUS: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  prepare: { status: 'closed', basis: 'being prepared to open' },
};
const KIND: Record<string, SourceItem['kind']> = { Pistes: 'run', 'Remontées mécaniques': 'lift' };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const page = (raw: RawResponses) => {
  if (!raw.official) throw new Error('grandbornand: missing raw response "official"');
  return cheerio.load(raw.official);
};

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = page(raw);
    const items: SourceItem[] = [];
    for (const block of $('.woody-component-snowflake').first().find('.snowflake-sector-single').toArray()) {
      const sector = clean($(block).find('.sector-name').text());
      for (const header of $(block).find('.sector-sub-header').toArray()) {
        const kind = KIND[clean($(header).find('.title').text())];
        if (!kind) continue;
        for (const el of $(header).next('.sector-content').children('.item').toArray()) {
          const source_name = clean($(el).children('.title').text());
          if (!source_name) continue;
          const state = $(el).children('.status');
          const code = (state.attr('class') ?? '').split(/\s+/).find((c) => c && c !== 'status') ?? '';
          const hours = /^(\d\d:\d\d) - (\d\d:\d\d)$/.exec(clean($(el).children('.horaires').text()));
          items.push({
            kind,
            source_name,
            ...(STATUS[code] ?? { status: 'unknown' }),
            raw_status: clean(state.text()),
            sector,
            ...(hours ? { hours: { opens: hours[1], closes: hours[2] } } : {}),
          });
        }
      }
    }
    for (const kind of ['run', 'lift']) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`grandbornand: no ${kind}s on the page`);
    }
    return items;
  },
  sourceChangedAt(raw) {
    const m = /(\d{1,2}) (\p{L}+) (\d{4}) - (\d{2}:\d{2})$/u.exec(clean(page(raw)('.snowflake-last-modified').first().text()));
    const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
    return m && month ? `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}T${m[4]}:00` : undefined;
  },
};

export default adapter;
