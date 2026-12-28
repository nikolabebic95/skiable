// Infosnow's older report for Hoch-Ybrig: a page with one block per topic ("Anlagen (13 von 13 Anlagen in Betrieb)"), each
// a table of cells in threes: the state's icon (…/state/2/<n>.svg), the symbol (…/svg/color/<n>.svg for a lift,
// …/pisten/100/<symbol>/<number>.png for a piste, number 0 when it has none) and the name.
//
// Status mapping (the number of the state's icon):
//   1 offen -> open, 2 in Vorbereitung -> closed, 3 geschlossen -> closed, anything else (4 besetzt) -> unknown
//
// The page's "Letzte Änderung" moves every 15 minutes without anything changing, so there is no update time.
import * as cheerio from 'cheerio';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { KINDS } from '../_shared/infosnow.ts';

const KEY = 'infosnow';
const STATES: Record<string, ItemStatus> = { 1: 'open', 2: 'closed', 3: 'closed' };

export default {
  parse(raw, config) {
    if (!raw[KEY]) throw new Error(`${config.id}: missing "${KEY}" response`);
    const $ = cheerio.load(raw[KEY]);
    const all = $('.block').toArray().flatMap((block) => {
      const kind = /^\s*Anlagen/.test($(block).children('h1').text()) ? 'lift' : /^\s*Pisten/.test($(block).children('h1').text()) ? 'run' : undefined;
      if (!kind) return [];
      return $(block).find('td.txtBox').toArray().flatMap((td) => {
        const name = $(td).text().replace(/\s+/g, ' ').trim();
        const symbolCell = $(td).prev('td.iconBox');
        const [, symbol, number] = /\/(?:color|pisten\/\d+)\/(\d+)(?:\/(\d+))?\./.exec(symbolCell.children('img').attr('src') ?? '') ?? [];
        const state = /\/state\/\d+\/(\d+)\./.exec(symbolCell.prev('td.iconBox').children('img').attr('src') ?? '')?.[1];
        return name && KINDS[symbol ?? ''] === kind ? [{ kind, name, number, state } as const] : [];
      });
    });
    for (const kind of ['lift', 'run']) {
      if (!all.some((i) => i.kind === kind)) throw new Error(`${config.id}: no ${kind}s in the "${KEY}" response`);
    }
    // Three ski routes are number 12, so that number would find the wrong one's line on the map.
    const uses = (number: string) => all.filter((i) => i.number === number).length;
    return all.map(({ kind, name, number, state }): SourceItem => ({
      kind,
      source_name: name,
      ...(number && number !== '0' && uses(number) === 1 ? { source_id: number } : {}),
      status: STATES[state ?? ''] ?? 'unknown',
      ...(state ? { raw_status: state } : {}),
    }));
  },
} satisfies StatusAdapter;
