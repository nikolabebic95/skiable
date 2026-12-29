import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange, widest } from '../../scripts/lib/hours.ts';

// Source: the Val di Fassa tourism board, one server-rendered page per ski area
// (https://www.fassa.com/en/ski-lifts-slopes/ski-areas/<area>): belvedere (Canazei/Campitello/Alba, on the Sella
// Ronda), buffaure (Pozza), catinaccio (Vigo) and carezza.
// The first table headed "Lift" lists one lift per top-level <tr> (the second such table is queue times):
//   td0: <b>Name</b> - n.101<br/>type; td1: state (img alt "Open"/"Closed"); td2: hours;
//   td3: a nested table of the slopes served by that lift, each row with a difficulty img (alt LBL_RED/...),
//   td.td-slope-name "Col dei Rossi ( 1673 m)" and td.aperto-chiuso-piste-impianti "Open"/"Closed".
// A slope served by several lifts repeats under each one, so slopes are de-duplicated by name + length.
// Different slopes can share a name (the red and the blue "Frommer"), so those get "Frommer (700 m)" as source_id.
// Hours: td2 ("08:30-16:40") per lift; a slope gets the widest hours of the lifts serving it.
// tr.table-collapser rows hold ticket prices, not lifts. A summary box states "20 / 23 Open ski lifts".

const AREAS = ['belvedere', 'buffaure', 'catinaccio', 'carezza'];

function fassaStatus(text: string): ItemStatus {
  if (/^open$/i.test(text)) return 'open';
  if (/^closed$/i.test(text)) return 'closed';
  return 'unknown';
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function parseArea(html: string, area: string): SourceItem[] {
  const $ = cheerio.load(html);
  const table = $('table')
    .filter((_, t) => clean($(t).children('tbody').first().children('tr').first().children('th').first().text()) === 'Lift'
      || clean($(t).children('tr').first().children('th').first().text()) === 'Lift')
    .first();
  if (!table.length) throw new Error(`valdifassa: no lift table on the "${area}" page; page changed?`);
  const rows = table.children('tbody').length ? table.children('tbody').children('tr') : table.children('tr');
  const lifts: SourceItem[] = [];
  const runs = new Map<string, SourceItem & { length?: string }>();
  rows.each((_, tr) => {
    const $tr = $(tr);
    const tds = $tr.children('td');
    if ($tr.hasClass('table-collapser') || tds.length < 4) return;
    const name = clean(tds.eq(0).find('b').first().text());
    if (!name) return;
    const info = clean(tds.eq(0).text());
    const number = info.match(/n\.\s*(\d+)/)?.[1];
    const state = clean(tds.eq(1).text());
    const hours = parseTimeRange(clean(tds.eq(2).text()));
    lifts.push({
      kind: 'lift',
      source_name: name,
      status: fassaStatus(state),
      raw_status: [state, number && `no. ${number}`].filter(Boolean).join('; '),
      sector: area,
      ...(hours ? { hours } : {}),
    });
    tds.eq(3).find('tr').each((_, sr) => {
      const $sr = $(sr);
      const label = clean($sr.find('td.td-slope-name').text());
      if (!label) return;
      const m = label.match(/^(.*?)\s*\(\s*(\d+)\s*m\s*\)$/);
      const runName = m ? m[1] : label;
      const key = `${runName}|${m?.[2] ?? ''}`;
      const seen = runs.get(key);
      if (seen) {
        // A run is skiable while any lift serving it runs.
        const h = widest([seen.hours, hours]);
        if (h) seen.hours = h;
        return;
      }
      const runState = clean($sr.find('td.aperto-chiuso-piste-impianti').text());
      const difficulty = $sr.find('img[alt^="LBL_"]').attr('alt') ?? '';
      runs.set(key, {
        kind: 'run',
        source_name: runName,
        length: m?.[2],
        status: fassaStatus(runState),
        raw_status: [runState, difficulty, m && `${m[2]} m`].filter(Boolean).join('; '),
        sector: area,
        ...(hours ? { hours: { ...hours } } : {}),
      });
    });
  });
  if (lifts.length === 0) throw new Error(`valdifassa: parsed 0 lifts on the "${area}" page; page changed?`);
  const total = clean($('body').text()).match(/\d+ \/ (\d+) Open ski lifts/);
  if (total && Number(total[1]) !== lifts.length) {
    throw new Error(`valdifassa: parsed ${lifts.length} lifts on the "${area}" page but it says ${total[1]}; page changed?`);
  }
  const slopes = [...runs.values()];
  const named = (name: string) => slopes.filter((r) => r.source_name === name).length;
  return [
    ...slopes.map(({ length, ...r }) => (length && named(r.source_name) > 1 ? { ...r, source_id: `${r.source_name} (${length} m)` } : r)),
    ...lifts,
  ];
}

const adapter: StatusAdapter = {
  parse(raw) {
    return AREAS.flatMap((area) => {
      const html = raw[area];
      if (!html) throw new Error(`valdifassa: missing "${area}" response`);
      return parseArea(html, area);
    });
  },
};

export default adapter;
