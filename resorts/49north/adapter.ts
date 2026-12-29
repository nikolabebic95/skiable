import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Sources: trail-status has a heading per basin and under it every trail as <h4>Name - <span>Open|Groomed|Closed</span></h4>.
// A groomed trail is listed as Groomed instead of Open. The list leaves out the last few trails (Virtue, Ursula's Alley); their
// states are only in the script that colours the page's interactive map, which repeats every row of the list.
// expanded-conditions names the chairs that are running ("Chairs Operating"). It doesn't say anything about the others, so
// they are left out and stay unknown.

type Reading = { status: ItemStatus; basis?: string };

const TRAIL_STATES: Record<string, Reading> = {
  Open: { status: 'open' },
  Groomed: { status: 'open', basis: 'groomed' },
  Closed: { status: 'closed' },
};
const MAP_ROW = /basin_name = \$\.trim\("([^"]*)"\);\s*list\.push\(\{\s*status: "([^"]*)"/g;
const LIFT_NAME = /^[^()]*\b(quad|triple|double|chair|express|conveyor|carpet|lift)$/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function trailPage(raw: Record<string, string>): string {
  if (!raw.trails) throw new Error('49north: missing "trails" response');
  return raw.trails;
}

function trails(html: string): SourceItem[] {
  const $ = cheerio.load(html);
  const items = new Map<string, SourceItem>();
  $('h3').each((_, h3) => {
    const sector = clean($(h3).text());
    if (!sector.endsWith(' BASIN')) return;
    $(h3).nextAll('h4').each((_, h4) => {
      const state = clean($(h4).children('span').text());
      const name = clean($(h4).contents().first().text()).replace(/\s*-$/, '');
      if (!name || name.endsWith('/')) return; // "mountain-info/", a row whose name got lost
      const seen = items.get(name);
      const item: SourceItem = { kind: 'run', source_name: name, ...(TRAIL_STATES[state] ?? { status: 'unknown' }), raw_status: state, sector };
      // Trails on the edge of two basins are listed in both
      if (!seen) items.set(name, item);
      else if (seen.status !== item.status) items.set(name, { ...item, status: 'unknown', basis: undefined, raw_status: `${seen.raw_status}; ${state}` });
    });
  });
  if (!items.size) throw new Error('49north: no trails on the page');
  let sector: string | undefined;
  for (const [, rowName, state] of html.matchAll(MAP_ROW)) {
    const name = clean(rowName);
    if (state === 'Header') sector = name;
    else if (name && !name.endsWith('/') && !items.has(name)) {
      items.set(name, { kind: 'run', source_name: name, ...(TRAIL_STATES[state] ?? { status: 'unknown' }), raw_status: state, sector });
    }
  }
  return [...items.values()];
}

function chairs(html: string): SourceItem[] {
  const $ = cheerio.load(html);
  const heading = $('h4').filter((_, el) => clean($(el).text()) === 'Chairs Operating');
  if (!heading.length) throw new Error('49north: no "Chairs Operating" in the conditions report');
  return clean(heading.first().next('h3').text())
    .split(/,|\s&\s|\band\s/)
    .map(clean)
    .filter(Boolean)
    .map((name) => ({ kind: 'lift', source_name: name, status: LIFT_NAME.test(name) ? 'open' : 'unknown', raw_status: 'Chairs Operating', source_key: 'conditions' }));
}

const adapter: StatusAdapter = {
  parse(raw) {
    return [...trails(trailPage(raw)), ...(raw.conditions ? chairs(raw.conditions) : [])];
  },

  /** "Last updated: 12/25/26 at 4:12am": the trails' own, the second on the page; the first is the weather's. */
  sourceChangedAt(raw) {
    const m = /class="mountain-stats"[\s\S]*?Last updated:\s*(\d{1,2})\/(\d{1,2})\/(\d{2}) at (\d{1,2}):(\d{2})(am|pm)/i.exec(trailPage(raw));
    if (!m) return undefined;
    const hour = (Number(m[4]) % 12) + (m[6].toLowerCase() === 'pm' ? 12 : 0);
    const pad = (n: string | number) => String(n).padStart(2, '0');
    return `20${m[3]}-${pad(m[1])}-${pad(m[2])}T${pad(hour)}:${m[5]}:00`;
  },
};

export default adapter;
