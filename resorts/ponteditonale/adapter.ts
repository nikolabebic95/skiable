import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: https://www.pontedilegnotonale.com/en/ski-area/lifts/ and .../runs/ (server-rendered). One table per area, with
// the area in its caption ("Lifts in Temù"). Rows are tr.pagina-live-overview__row; the state is the class is-open or
// is-closed (the status cell is only an icon). There are no numbers, hours or update time.
//
// Status mapping: is-open -> open, is-closed -> closed, neither or both -> unknown.
//
// Three runs have a twin ("Valena" and "Valena I") that nothing on the page or the map tells apart. matching.yaml links
// both to the same map ways, which is right only while they agree; when they don't, both are unknown.

const TWINS = ['Presanella', 'Cadì Carosello', 'Valena'];

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function rows(html: string | undefined, key: string, kind: ItemKind): SourceItem[] {
  if (!html) throw new Error(`ponteditonale: missing raw response "${key}"`);
  const $ = cheerio.load(html);
  const items = $('tr.pagina-live-overview__row').toArray().map((tr): SourceItem => {
    const states = (['open', 'closed'] as ItemStatus[]).filter((s) => $(tr).hasClass(`is-${s}`));
    const sector = /\bin (.+)$/.exec(clean($(tr).closest('table').children('caption').text()))?.[1];
    return {
      kind,
      source_name: clean($(tr).children('td[data-label="Name"]').text()),
      status: states.length === 1 ? states[0] : 'unknown',
      raw_status: states.map((s) => `is-${s}`).join(' '),
      ...(sector ? { sector } : {}),
    };
  });
  if (!items.length || items.some((i) => !i.source_name)) throw new Error(`ponteditonale: unrecognised structure of "${key}"`);
  return items;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const runs = rows(raw.runs, 'runs', 'run');
    for (const name of TWINS) {
      const twins = runs.filter((r) => r.source_name === name || r.source_name === `${name} I`);
      if (new Set(twins.map((r) => r.status)).size > 1) for (const r of twins) r.status = 'unknown';
    }
    return [...rows(raw.lifts, 'lifts', 'lift'), ...runs];
  },
};

export default adapter;
