import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: the official "Open facilities" page of Schmittenbahnen AG (server-rendered HTML),
// https://www.schmitten.at/en/Winter-on-the-mountain/Skiing/Open-slopes-facilities
// It has three tabs (nav links -> tab panes, each with one <table>):
//   "Facilities" -> lifts, rows like "7 Schmittenhöhebahn" (lift number + name)
//   "Pistes"     -> runs,  rows like "1 Breiteckpiste, open from 4. December" (number + name + optional note;
//                   the note is moved into raw_status). Some runs appear twice (separate segments).
//   "Highlights" -> Snowpark, Funslope XXL, Nightslope, winter hiking, cross-country, ...; only the ones that are
//                   slopes of their own on the map (HIGHLIGHT_RUN) are read, as runs
// Each row's first cell (.state-icon-container) holds the status icon. Lift rows end with a cell like
// "planned: 11 December 2026 - 29 March 2027<br>8.30 am - 5.00 pm"; the time range is read as the hours.
//
// Status mapping (classes of the status icon, per the page's own legend):
//   icon-status-offen (text-success)               -> open
//   icon-status-offen + icon--blink / text-orange  -> closed ("in preparation")
//   icon-status-gesperrt                           -> closed
//   anything else                                  -> unknown

const LIFT_TAB = /facilit|lift|anlagen/i;
const RUN_TAB = /piste|slope/i;
const HIGHLIGHT_TAB = /highlight/i;
const HIGHLIGHT_RUN = /^(Skimovie-Track|Snowpark|Funslope XXL|Schmidolins Dragon Park)$/i;
const NUMBERED = /^(X?\d{1,3}[a-z]?)\s+(.+)$/i;
// Editorial suffix after a comma, e.g. ", open from 4. December" or ", oben from 7 December".
const NOTE = /^(.*?),\s*((?:open|oben|from|ab|until|bis|geöffnet|closed|gesperrt)\b.*)$/i;
// The "Pistes" tab also lists the Ronachkopf ski-touring/snowshoe route.
const NON_SKI = /skitour|ski tour|snowshoe|hiking|winterwander|loipe|cross.country|toboggan|rodel/i;
const GENERIC_CLASSES = new Set(['icon', 'icon--status']);

function mapStatus(classes: string[]): ItemStatus {
  if (classes.includes('icon-status-offen')) {
    return classes.includes('icon--blink') || classes.includes('text-orange') ? 'closed' : 'open';
  }
  if (classes.includes('icon-status-gesperrt')) return 'closed';
  return 'unknown';
}

function parseTable($: cheerio.CheerioAPI, pane: cheerio.Cheerio<any>, kind: ItemKind): SourceItem[] {
  const items: SourceItem[] = [];
  pane.find('table tbody tr').each((_, tr) => {
    const $tr = $(tr);
    const icon = $tr.find('td.state-icon-container i, td.state-icon-container span').first();
    const cells = $tr.children('td');
    if (!icon.length || cells.length < 2) return;
    let text = $(cells[1]).text().replace(/\s+/g, ' ').trim();
    if (!text || NON_SKI.test(text)) return;
    let note: string | undefined;
    const n = NOTE.exec(text);
    if (n) {
      text = n[1].trim();
      note = n[2].trim();
    }
    const m = NUMBERED.exec(text);
    const id = m?.[1];
    const classes = (icon.attr('class') ?? '').split(/\s+/).filter(Boolean);
    const raw = [classes.filter((c) => !GENERIC_CLASSES.has(c)).join(' '), note].filter(Boolean).join('; ');
    const hours = parseTimeRange(cells.slice(2).text().replace(/\s+/g, ' '));
    items.push({
      kind,
      // Lifts: the number is a code, the name is what OSM uses. Runs: keep the full label.
      source_name: kind === 'lift' && m ? m[2].trim() : text,
      ...(id ? { source_id: id } : {}),
      status: mapStatus(classes),
      raw_status: raw,
      ...(hours ? { hours } : {}),
    });
  });
  return items;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const body = raw.official;
    if (!body) throw new Error('schmitten: missing "official" response');
    const $ = cheerio.load(body);
    let liftPane: cheerio.Cheerio<any> | undefined;
    let runPane: cheerio.Cheerio<any> | undefined;
    let highlightPane: cheerio.Cheerio<any> | undefined;
    $('a[data-toggle="tab"][href^="#"], a[role="tab"][href^="#"]').each((_, a) => {
      const label = $(a).text().trim();
      const pane = $(`div.tab-pane[id="${$(a).attr('href')!.slice(1)}"]`);
      if (!pane.length) return;
      if (!liftPane && LIFT_TAB.test(label)) liftPane = pane;
      else if (!runPane && RUN_TAB.test(label)) runPane = pane;
      else if (!highlightPane && HIGHLIGHT_TAB.test(label)) highlightPane = pane;
    });
    if (!liftPane || !runPane) {
      throw new Error('schmitten: could not find the "Facilities"/"Pistes" tabs; page structure changed?');
    }
    const lifts = parseTable($, liftPane, 'lift');
    const runs = parseTable($, runPane, 'run');
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`schmitten: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    }
    const highlights = highlightPane ? parseTable($, highlightPane, 'run').filter((i) => HIGHLIGHT_RUN.test(i.source_name)) : [];
    return [...runs, ...highlights, ...lifts];
  },
};

export default adapter;
