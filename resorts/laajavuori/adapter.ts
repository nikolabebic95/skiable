import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { inRecentYear } from '../_shared/yearless.ts';

// Source: https://laajis.fi/rinneinfo/, with lists of slopes ("rinteet"), lifts ("hissit") and the rest ("muut"):
//   <ul class="lri-list" data-list="rinteet"><li class="lri-item" data-open="1"><span class="lri-badge">1</span> …
//   <span class="lri-name">Eturi</span> … <span class="lri-pill lri-auki">Auki</span></li> …
// A partly open one ("Osittain auki") has data-open="1". The rest are parks, trails, a sledging hill and shelters, except for
// two that are runs on our map. The page repeats the lifts further down in a list without data-list.
//
// Today's hours, or tomorrow's in the evening: <div class="lri-top" data-day="2026-12-29" data-from="10:00" data-to="18:00">.

const LISTS: [string, ItemKind][] = [['rinteet', 'run'], ['hissit', 'lift'], ['muut', 'run']];
const RUNS_AMONG_THE_REST = ['Auriksen Ränni', 'FIS-kumpareet'];
const STATES: Record<string, ItemStatus> = { '1': 'open', '0': 'closed' };

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

const adapter = {
  parse(raw) {
    if (!raw.official) throw new Error('laajavuori: missing raw response "official"');
    const $ = cheerio.load(raw.official);
    const items: SourceItem[] = [];
    for (const [list, kind] of LISTS) {
      for (const li of $(`ul[data-list="${list}"] > li`).toArray()) {
        const name = clean($(li).find('.lri-name').text());
        if (!name || (list === 'muut' && !RUNS_AMONG_THE_REST.includes(name))) continue;
        const number = clean($(li).find('.lri-badge').text());
        items.push({
          kind,
          ...(number ? { source_id: number } : {}),
          source_name: name,
          status: STATES[$(li).attr('data-open') ?? ''] ?? 'unknown',
          raw_status: clean($(li).find('.lri-pill').text()),
        });
      }
    }
    const lifts = items.filter((i) => i.kind === 'lift').length;
    const runs = items.length - lifts;
    if (!lifts || !runs) throw new Error(`laajavuori: unrecognised page structure (parsed ${lifts} lifts, ${runs} runs)`);
    return items;
  },

  /** "Päivitetty 27.12. klo 10.45" */
  sourceChangedAt(raw) {
    const m = /Päivitetty (\d{1,2})\.(\d{1,2})\. klo (\d{1,2})[.:](\d{2})/.exec(cheerio.load(raw.official)('.lri-upd').text());
    return m ? inRecentYear(Number(m[2]), Number(m[1]), Number(m[3]), Number(m[4])) : undefined;
  },

  hours(raw) {
    const top = cheerio.load(raw.official)('.lri-top');
    const [day, opens, closes] = ['data-day', 'data-from', 'data-to'].map((a) => top.attr(a));
    return day && opens && closes ? [{ from: day, to: day, opens, closes }] : [];
  },
} satisfies StatusAdapter;

export default adapter;
