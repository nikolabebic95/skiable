import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the server-rendered "Nowbox" page of kaunertaler-gletscher.at
// (https://www.kaunertaler-gletscher.at/en/kaunertal-glacier/nowbox.html). Shape (abridged):
//   <div class="statusWrapper"> <div class="tableTopBar"><h3>Kaunertal Glacier</h3><span>Modified at …</span></div>
//     <table class="ktgTable"> <thead>Liftname | Time | Lift status | Lift type</thead>
//       <tr><td class="hideOnMobile">Karlesjochbahn</td><td class="showOnMobile">…</td><td class="workingPeriod">09:00 - 16:00</td>
//           <td class="status"><div class="tableDot "></div></td><td class="type"><i class="icon icon-gondel"></i></td></tr>
//   … and a second table <thead>Slopenumber | Slopename | Slope status | Typ</thead>
//       <tr><td><span class="nrColor color-blue">1</span></td><td class="workingPeriod">Murml</td>
//           <td class="status"><div class="tableDot closed"></div></td><td class="classification">Easy</td></tr>
// The slope number is the piste number on the official map and the OSM `ref`. Slopes include a toboggan run (R),
// a fun slope (F), the snow park (S) and a tubing lane (T); those are skipped. The x/z "Gletscherstraße" items are kept.
//
// Status: the dot is green (no extra class) when open and red (`closed`) when closed, per the site's CSS
// (.tableDot { background: #43aa12 } .tableDot.closed { background: #e93333 }). Any other class -> unknown.

const NON_SKI = /rodel|toboggan|funslope|fun slope|snowpark|tubing/i;
const KNOWN_DOT_CLASSES = new Set(['tableDot', 'closed']);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function dotStatus($: cheerio.CheerioAPI, cell: cheerio.Cheerio<any>): { status: ItemStatus; raw: string } {
  const dot = cell.find('.tableDot').first();
  if (dot.length === 0) return { status: 'unknown', raw: 'no status dot' };
  const classes = (dot.attr('class') ?? '').split(/\s+/).filter(Boolean);
  if (classes.some((c) => !KNOWN_DOT_CLASSES.has(c))) return { status: 'unknown', raw: classes.join(' ') };
  return classes.includes('closed') ? { status: 'closed', raw: 'closed (red)' } : { status: 'open', raw: 'open (green)' };
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.nowbox;
    if (!body) throw new Error('kaunertal: missing "nowbox" response');
    const $ = cheerio.load(body);
    const tables = $('table.ktgTable');
    if (tables.length === 0) throw new Error('kaunertal: no status tables (table.ktgTable) on the nowbox page; page format changed?');

    const items: SourceItem[] = [];
    let liftTables = 0;
    let slopeTables = 0;
    tables.each((_, t) => {
      const table = $(t);
      const heading = clean(table.closest('.statusWrapper').find('.tableTopBar h3').first().text());
      const sector = heading.replace(/^slopes at\s+/i, '') || undefined;
      const head = clean(table.find('thead').text()).toLowerCase();
      const rows = table.find('tbody tr');
      if (head.startsWith('liftname')) {
        liftTables++;
        rows.each((_, tr) => {
          const cells = $(tr).children('td');
          const name = clean(cells.first().text());
          if (!name) return;
          const { status, raw: rawStatus } = dotStatus($, $(tr).children('td.status'));
          items.push({ kind: 'lift', source_name: name, status, raw_status: rawStatus, ...(sector ? { sector } : {}) });
        });
      } else if (head.startsWith('slopenumber')) {
        slopeTables++;
        rows.each((_, tr) => {
          const cells = $(tr).children('td');
          const number = clean(cells.eq(0).text());
          const name = clean(cells.eq(1).text());
          if (!name || NON_SKI.test(name)) return;
          const { status, raw: rawStatus } = dotStatus($, $(tr).children('td.status'));
          items.push({
            kind: 'run',
            source_name: name,
            ...(number ? { source_id: number } : {}),
            status,
            raw_status: rawStatus,
            ...(sector ? { sector } : {}),
          });
        });
      } else {
        throw new Error(`kaunertal: unexpected status table with header "${head}"`);
      }
    });

    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (liftTables === 0 || slopeTables === 0 || lifts === 0 || runs === 0) {
      throw new Error(`kaunertal: parsed ${lifts} lifts and ${runs} runs from the nowbox page; expected both > 0`);
    }
    return items;
  },
};

export default adapter;
