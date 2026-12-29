import { load } from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.high1.com/ski/slopeView.do, one page with a table of slopes and one with a table of lifts. Each row
// has a mark for the day (주간) and then one for the night (야간); the states are the day's. The pages don't say when
// they were updated.

const clean = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim();

/** "제우스 (Zeus)", "주피터(JUPITER)" -> "Zeus", "Jupiter" */
function english(s: string): string | undefined {
  const name = /\(([A-Za-z ]+)\)/.exec(s)?.[1].trim();
  return name && name[0].toUpperCase() + name.slice(1).toLowerCase();
}

function stateOf(classes: string | undefined): ItemStatus {
  if (/\bopen$/.test(classes ?? '')) return 'open';
  if (/\bclose$/.test(classes ?? '')) return 'closed';
  return 'unknown';
}

/** The rows with a state, as their cells' texts and the day's mark. */
function rows(html: string | undefined, key: string) {
  if (!html) throw new Error(`high1: missing "${key}" response`);
  const $ = load(html);
  const found = $('tr:has(.slope_open)')
    .toArray()
    .map((tr) => {
      const mark = $(tr).find('.slope_open').first();
      return {
        cells: $(tr).children().toArray().map((c) => clean($(c).text())),
        status: stateOf(mark.attr('class')?.trim()),
        raw_status: clean(mark.text()),
      };
    });
  if (!found.some((r) => r.status !== 'unknown')) throw new Error(`high1: no ${key} with a known state on the page`);
  return found;
}

const adapter = {
  parse(raw) {
    let group = '';
    const runs = rows(raw.runs, 'runs').map(({ cells, ...state }): SourceItem => {
      // The first slope of a group has the group's name in front: "제우스 (Zeus)", "Ⅰ"
      const first = english(cells[0]);
      group = first ?? group;
      return { kind: 'run', source_name: `${group} ${cells[first ? 1 : 0]}`, sector: group, ...state };
    });
    const lifts = rows(raw.lifts, 'lifts').map(({ cells, ...state }): SourceItem => {
      const name = cells.map(english).find((n) => n) ?? cells[0];
      return { kind: 'lift', source_name: name, ...state };
    });
    return [...runs, ...lifts];
  },
} satisfies StatusAdapter;

export default adapter as StatusAdapter;
