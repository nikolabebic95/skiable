import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';

// Source: https://tarnabyalpint.se/skidakning/pistrapport/, where each lift is followed by the slopes it serves:
//   <div class="tb-pr-list-liftheader"><h3>Ingemarliften (4)</h3><img data-src="…/Icon_Lift_oppen.svg"></div>
//   <div class="tb-pr-list-liftot">Öppettider: 09:00 - 16:00</div>
//   <div class="tb-pr-list-row"> … tb-pr-list-nedfart: "Staffans (11)" … tb-pr-list-status: "stangd"
// A slope is "preparerad" (groomed), "offpist" (not groomed) or "stangd" (closed); the page counts the first two as open.
// A slope that two lifts serve is listed under both.

const LIFT: Record<string, ItemStatus> = { 'Icon_Lift_oppen.svg': 'open', 'Icon_Lift_stangd.svg': 'closed' };
const RUN: Record<string, ItemStatus> = { preparerad: 'open', offpist: 'open', stangd: 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function nameAndNumber(text: string): Pick<SourceItem, 'source_id' | 'source_name'> {
  const m = /^(.+?) ?\((\d+)\)$/.exec(clean(text));
  return m ? { source_id: m[2], source_name: m[1] } : { source_name: clean(text) };
}

export default {
  parse(raw) {
    if (!raw.official) throw new Error('tarnaby: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const lifts: SourceItem[] = [];
    const runs = new Map<string, SourceItem>();
    for (const el of $('.tb-pr-list-liftheader, .tb-pr-list-liftot, .tb-pr-list-row:not(.tb-pr-list-pistheader)').toArray()) {
      if ($(el).hasClass('tb-pr-list-liftheader')) {
        // The images load lazily: "src" is a placeholder until then.
        const img = $(el).find('img');
        const icon = (img.attr('data-src') ?? img.attr('src') ?? '').split('/').pop()!;
        lifts.push({ kind: 'lift', ...nameAndNumber($(el).find('h3').text()), status: LIFT[icon] ?? 'unknown', raw_status: icon });
      } else if ($(el).hasClass('tb-pr-list-liftot')) {
        const hours = parseTimeRange($(el).text());
        const lift = lifts.at(-1);
        if (hours && lift?.status === 'open') lift.hours = hours;
      } else {
        const id = nameAndNumber($(el).find('.tb-pr-list-nedfart').text());
        const state = clean($(el).find('.tb-pr-list-status').text());
        if (!id.source_name || id.source_name === 'Nedfart') continue;
        const key = id.source_id ?? id.source_name;
        const before = runs.get(key);
        const status = RUN[state] ?? 'unknown';
        if (!before) runs.set(key, { kind: 'run', ...id, status, raw_status: state });
        else if (before.status !== status) runs.set(key, { ...before, status: 'unknown', raw_status: `${before.raw_status} / ${state}` });
      }
    }
    const items = [...lifts, ...runs.values()];
    for (const kind of ['lift', 'run']) {
      if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`tarnaby: no ${kind}s with a state on the page`);
    }
    return items;
  },
} satisfies StatusAdapter;
