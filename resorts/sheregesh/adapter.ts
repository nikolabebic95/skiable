import * as cheerio from 'cheerio';
import { sourceTime } from '../../scripts/lib/hours.ts';
import type { ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://sheregesh.su/live. One table with a heading row per sector and a row per lift: a picture with the lift's
// number, a picture for its state, and its name followed by a description. The page doesn't list runs.

const STATES: Record<string, ItemStatus> = { green: 'open', red: 'closed' }; // "nd" is no data

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses) {
  if (!raw.official) throw new Error('sheregesh: missing "official" response');
  return cheerio.load(raw.official);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw);
    const items: SourceItem[] = [];
    let sector = '';
    $('table.table_live tr').each((_, tr) => {
      const heading = clean($(tr).children('.svodki_zag').text());
      if (heading) sector = heading;
      const td = $(tr).children('td');
      const id = /lift(\d+)\./.exec(td.eq(0).find('img').attr('src') ?? '')?.[1];
      const name = clean(td.eq(2).children('div').first().contents().not('.ser4').text());
      if (!id || !name) return;
      const state = /([^/]+)\.\w+$/.exec(td.eq(1).find('img').attr('src') ?? '')?.[1] ?? '';
      items.push({ kind: 'lift', source_id: id, source_name: name, status: STATES[state] ?? 'unknown', raw_status: state, sector });
    });
    if (!items.some((i) => i.status !== 'unknown')) throw new Error('sheregesh: no lifts with a state on the page');
    return items;
  },

  /** "Информация о работе канатных дорог собрана 25.12.2026 в 09:22 и не будет обновляться в течение текущих суток": the
   *  lifts are written down once a day, so later in the day the status is hours old. */
  updatedAt(raw, config) {
    const m = /канатных дорог собрана (\d{2})\.(\d{2})\.(\d{4}) в (\d{1,2}):(\d{2})/.exec(clean(load(raw)('.ser2').text()));
    if (!m) throw new Error('sheregesh: no time for the lift states on the page');
    return new Date(sourceTime(`${m[3]}-${m[2]}-${m[1]}T${m[4].padStart(2, '0')}:${m[5]}`, config.timezone));
  },

  /** "Время работы подъемников с 9:00 до 16:45", then the evening hours of single sectors, which not all their lifts have. */
  hours(raw) {
    const m = /подъемников с (\d{1,2})[:.](\d{2}) до (\d{1,2})[:.](\d{2})/.exec(clean(load(raw)('.vremya_raboti').text()));
    return m ? [{ opens: `${m[1].padStart(2, '0')}:${m[2]}`, closes: `${m[3].padStart(2, '0')}:${m[4]}` }] : [];
  },
};

export default adapter;
