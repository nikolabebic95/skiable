// Mythenregion's status page (https://www.mythenregion.ch/winter/info/anlagenbericht/), which lists the lifts and pistes of
// three ski areas together: Ibergeregg, Brunni-Holzegg and Brunni-Haggenegg. It doesn't say which area an item is in, so
// areaOf() does, from the lift's name or the piste's number. What it doesn't recognise goes to Ibergeregg, so that every
// item is in exactly one resort and a new one shows up in that resort's match report.
//
// Status mapping (the cell's class): open -> open, closed -> closed, prepare (in Vorbereitung) -> closed.
//
// "Aktualisiert um 22.12, 28.12.2026" is only the minute the page was requested, so there is no update time.
import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

const KEY = 'mythenregion';
const KINDS: Record<string, ItemKind> = { Anlagen: 'lift', Pisten: 'run' };
const STATES: Record<string, ItemStatus> = { open: 'open', closed: 'closed', prepare: 'closed' };

export type MythenArea = 'ibergeregg' | 'brunniholzegg' | 'brunnihaggenegg';

export function areaOf(kind: ItemKind, name: string, number: number): MythenArea {
  if (kind === 'lift') {
    if (/Haggenegg/.test(name)) return 'brunnihaggenegg';
    return /Holzegg|Rotenflu/.test(name) ? 'brunniholzegg' : 'ibergeregg';
  }
  if (number >= 54 && number <= 61) return 'brunnihaggenegg';
  return number === 22 || (number >= 30 && number <= 45) ? 'brunniholzegg' : 'ibergeregg';
}

/** The adapter for one of the three areas, whose `mythenregion` source is the page above. */
export function mythenregionAdapter(area: MythenArea): StatusAdapter {
  return {
    parse(raw, config) {
      if (!raw[KEY]) throw new Error(`${config.id}: missing "${KEY}" response`);
      const $ = cheerio.load(raw[KEY]);
      const all = $('article').toArray().flatMap((article) => {
        const kind = KINDS[$(article).find('h1').first().text().trim()];
        if (!kind) return [];
        return $(article).find('table.report td').toArray().flatMap((td) => {
          const classes = (td.attribs.class ?? '').split(/\s+/);
          // Leaves out the legend, whose cells have a state only, and the cross-country tracks.
          const listed = kind === 'run' ? classes.includes('slope') : classes.some((c) => c.startsWith('icon-'));
          if (!listed) return [];
          const state = classes.find((c) => c in STATES);
          return [{ kind, name: $(td).text().replace(/\s+/g, ' ').trim(), number: td.attribs['data-slope'], state }];
        });
      });
      // Two pistes are number 11, so that number would find the wrong one's line on the map.
      const uses = (number: string) => all.filter((i) => i.number === number).length;
      const items = all.filter((i) => areaOf(i.kind, i.name, Number(i.number)) === area).map(({ kind, name, number, state }): SourceItem => ({
        kind,
        source_name: name,
        ...(number && uses(number) === 1 ? { source_id: number } : {}),
        status: state ? STATES[state] : 'unknown',
        ...(state ? { raw_status: state } : {}),
      }));
      for (const kind of ['lift', 'run']) {
        if (!items.some((i) => i.kind === kind)) throw new Error(`${config.id}: no ${kind}s in the "${KEY}" response`);
      }
      return items;
    },
  };
}
