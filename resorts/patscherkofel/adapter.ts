import * as cheerio from 'cheerio';
import { unknownWhenDifferent } from '../_shared/shared-line.ts';
import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the resort's "Live-Status" page (server-rendered), https://www.patscherkofelbahn.at/live-status/
// Lifts are <div class="facility-module--wrapper--<hash>"> with a name and a hidden "Lift geöffnet" or "Lift geschlossen";
// pistes are <div class="slope-module--wrapper--<hash>"> with a number, a name and "Piste geöffnet" or "Piste geschlossen".
// The hashes change when the site is rebuilt, so only the part before them is used. The page has the huts as facilities too,
// with other words.
// Most pistes share their name with others ("3", "3a", "6", "6a" and "6c" are all "Familienabfahrt"), so the number is part of ours.

/** Each is two lifts that are one line on the map. */
const ONE_LINE = [/^Patscherkofelbahn Sektion /, /^Zauberteppich /];

const STATUS: Record<string, ItemStatus> = { geöffnet: 'open', geschlossen: 'closed' };

const adapter: StatusAdapter = {
  parse(raw) {
    if (!raw.official) throw new Error('patscherkofel: missing "official" response');
    const $ = cheerio.load(raw.official);
    const items = new Map<string, SourceItem>();
    const read = (kind: 'run' | 'lift', module: string, word: string) => {
      $(`div[class*="${module}-module--wrapper"]`).each((_, el) => {
        const text = (part: string) => $(el).find(`[class*="${part}"]`).first().text().replace(/\s+/g, ' ').trim();
        const name = text(`${module}-module--text`);
        const state = text('sr-only-module--wrapper');
        if (!name || !state.startsWith(`${word} `)) return;
        const number = kind === 'run' ? text('slope-module--symbol') : '';
        const item: SourceItem = {
          kind,
          source_name: number ? `${number} ${name}` : name,
          ...(number ? { source_id: number } : {}),
          status: STATUS[state.slice(word.length + 1)] ?? 'unknown',
          raw_status: state,
        };
        // The page has every list twice, for its overlay and itself.
        items.set(`${kind}:${item.source_name}`, item);
      });
    };
    read('run', 'slope', 'Piste');
    read('lift', 'facility', 'Lift');
    const list = [...items.values()];
    for (const kind of ['run', 'lift']) {
      if (!list.some((i) => i.kind === kind)) throw new Error(`patscherkofel: no ${kind}s on the page; page structure changed?`);
    }
    for (const lifts of ONE_LINE) unknownWhenDifferent(list.filter((i) => i.kind === 'lift' && lifts.test(i.source_name)));
    return list;
  },
};

export default adapter;
