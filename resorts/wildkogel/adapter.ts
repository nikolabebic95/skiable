import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the official status page (server-rendered HTML),
// https://www.wildkogel-arena.at/de/bergbahnen-wildkogel/anlagen-pisten.html
// Two flat grids, div[data-type="lift"] and div[data-type="pist"], without an element per row: each row starts with a
// div[data-state] cell, followed by a number cell and a title cell (name, for lifts also the type), then for pistes the
// difficulty. Class names are generated, so they aren't used. Below each grid is "Zuletzt aktualisiert am 28.12.2026,
// 11:45 Uhr", in local time.
//
// Several pistes share a number at different difficulties (2 is leicht, mittel and schwer); those get the difficulty
// added to their id ("2 schwer"), so none is matched by number and matching.yaml says which is which.
//
// Status mapping (data-state): open -> open, closed -> closed, anything else -> unknown

const UPDATED = /Zuletzt aktualisiert am (\d{1,2})\.(\d{1,2})\.(\d{4}),?\s*(\d{1,2}):(\d{2})/g;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mapStatus(state: string): ItemStatus {
  return state === 'open' || state === 'closed' ? state : 'unknown';
}

function parseGrid($: cheerio.CheerioAPI, type: 'lift' | 'pist', kind: ItemKind): SourceItem[] {
  const rows = $(`div[data-type="${type}"] > [data-state]`).toArray().map((el) => {
    const state = $(el).attr('data-state')!;
    const [number, title, detail] = $(el).nextUntil('[data-state]').toArray();
    return {
      name: clean($(title).children('span').first().text()),
      number: clean($(number).text()),
      difficulty: kind === 'run' ? clean($(detail).text()) : '',
      state,
    };
  }).filter((r) => r.name);
  const count = new Map<string, number>();
  for (const { number } of rows) count.set(number, (count.get(number) ?? 0) + 1);
  return rows.map(({ name, number, difficulty, state }) => {
    const id = count.get(number)! > 1 && difficulty ? `${number} ${difficulty}` : number;
    return { kind, source_name: name, ...(number ? { source_id: id } : {}), status: mapStatus(state), raw_status: state };
  });
}

function read(raw: Record<string, string>): string {
  if (!raw.official) throw new Error('wildkogel: missing "official" response');
  return raw.official;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = cheerio.load(read(raw));
    const lifts = parseGrid($, 'lift', 'lift');
    const runs = parseGrid($, 'pist', 'run');
    if (lifts.length === 0 || runs.length === 0) {
      throw new Error(`wildkogel: parsed ${lifts.length} lifts and ${runs.length} runs; expected both > 0`);
    }
    return [...runs, ...lifts];
  },
  sourceChangedAt(raw) {
    const times = [...read(raw).matchAll(UPDATED)]
      .map(([, d, m, y, h, min]) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T${h.padStart(2, '0')}:${min}:00`);
    return times.sort().at(-1);
  },
};

export default adapter;
