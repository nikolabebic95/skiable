import * as cheerio from 'cheerio';
import { parseDate, sourceTime } from '../../scripts/lib/hours.ts';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.sattel-hochstuckli.ch/de/live/live.html. A list per kind, each item's state in its class. The lists also
// have the toboggan runs and what there is to do at the Mostelberg.

const KINDS: Record<string, SourceItem['kind']> = { Anlagen: 'lift', Pisten: 'run' };
const OTHER = /schlittel|rodelbahn|trampolin|indoorspielplatz/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function load(raw: RawResponses) {
  if (!raw.official) throw new Error('hochstuckli: missing "official" response');
  return cheerio.load(raw.official);
}

const adapter: StatusAdapter = {
  parse(raw) {
    const $ = load(raw);
    const items: SourceItem[] = [];
    $('h3.icon-title').each((_, h3) => {
      const kind = KINDS[clean($(h3).text())];
      if (!kind) return;
      $(h3).nextAll('.operating-list').first().children('.operating-list__element').each((_, el) => {
        const name = clean($(el).contents().not('p').text());
        if (!name || OTHER.test(name)) return;
        const state = /operating-list__element--([\w-]+)/.exec($(el).attr('class') ?? '')?.[1] ?? '';
        items.push({ kind, source_name: name, status: state === 'open' || state === 'closed' ? state : 'unknown', raw_status: state });
      });
    });
    for (const kind of ['lift', 'run'] as const) {
      if (!items.some((i) => i.kind === kind)) throw new Error(`hochstuckli: no ${kind}s on the page`);
    }
    return items;
  },

  /** "Montag, 28. Dezember 2026, Zustand: 22:00": the page takes the states over every hour. */
  updatedAt(raw, config) {
    const m = /(\d{1,2}\. \S+ \d{4}), Zustand: (\d{2}:\d{2})/.exec(clean(load(raw)('body').text()));
    const date = m && parseDate(m[1]);
    if (!date) throw new Error('hochstuckli: no time for the states on the page');
    return new Date(sourceTime(`${date}T${m[2]}`, config.timezone));
  },
};

export default adapter;
