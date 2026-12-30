// The snow report of the Grandvalira Resorts sites in Andorra (Grandvalira, Pal Arinsal, Ordino Arcalís).
//
// The page is server-rendered. It has one details.board-details per sector, with a .board-pane for each kind of thing:
// "Facilities" are the lifts and "Slopes" the runs. The other kinds (snowparks, children's tracks, snowshoe and
// ski-mountaineering routes, activities) aren't read, except the ones a resort names in `alsoRuns`; those have only the
// state in their aria-label. Each .badge has the name in .badge__label, and the kind or colour
// and the state in the aria-label of its .badge__icon: "Chairlift - Opened", "Slope Red - Partially opened".
//
// States, by the page's own legend and totals:
//   Opened, Enabled                       -> open
//   Partially opened, Partially enabled   -> open, as the page counts it
//   Opening foreseen                      -> closed: the page doesn't count it as open
//   Closed, In maintenance                -> closed
//   anything else ("Winter equipment")    -> unknown
import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { canonicalName } from '../../scripts/lib/match.ts';

const LISTS: Record<string, ItemKind> = { Facilities: 'lift', Slopes: 'run' };
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  Opened: { status: 'open' },
  Enabled: { status: 'open' },
  'Partially opened': { status: 'open', basis: 'partly open' },
  'Partially enabled': { status: 'open', basis: 'partly open' },
  'Opening foreseen': { status: 'closed', basis: 'expected to open' },
  Closed: { status: 'closed' },
  'In maintenance': { status: 'closed', basis: 'in maintenance' },
};

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

function load(raw: RawResponses, resortId: string) {
  if (!raw.official) throw new Error(`${resortId}: missing "official" response`);
  return cheerio.load(raw.official);
}

interface GrandvaliraResortsOptions {
  /** Snowparks and fun runs to read as runs, by their name on the page. */
  alsoRuns?: string[];
  /** Lifts between sectors, by their name under "Connections between sectors", which is outside the sectors. Not all of
   *  that list are lifts: Grandvalira's has directions like "Encamp - Soldeu". */
  alsoLifts?: string[];
}

/** The adapter for a resort whose `official` source is its snow report, in English. */
export function grandvaliraResortsAdapter({ alsoRuns = [], alsoLifts = [] }: GrandvaliraResortsOptions = {}) {
  const extraRuns = new Set(alsoRuns);
  return {
    parse(raw, config) {
      const $ = load(raw, config.id);
      const items: (SourceItem & { type: string })[] = [];
      $('details.board-details').each((_, el) => {
        const sector = clean($(el).children('summary').find('.badge__label').first().text());
        $(el).find('.board-pane').each((_, pane) => {
          const list = LISTS[clean($(pane).find('.progress-bar label').first().text())];
          $(pane).find('.badge').each((_, badge) => {
            const name = clean($(badge).find('.badge__label').first().text());
            const kind = list ?? (extraRuns.has(name) ? 'run' : undefined);
            if (!kind) return;
            const label = clean($(badge).find('.badge__icon').first().attr('aria-label'));
            const [, type, state] = list ? (/^(.*) - (.*)$/.exec(label) ?? []) : ['', '', label];
            items.push({
              kind,
              source_name: name,
              ...(STATES[state ?? ''] ?? { status: 'unknown' }),
              raw_status: label,
              sector,
              type: (type ?? '').replace(/^Slope /, '').toLowerCase(),
            });
          });
        });
      });
      $('.badge').not('details .badge').each((_, badge) => {
        const name = clean($(badge).find('.badge__label').first().text());
        if (!alsoLifts.includes(name)) return;
        const state = clean($(badge).find('.badge__icon').first().attr('aria-label'));
        items.push({ kind: 'lift', source_name: name, ...(STATES[state] ?? { status: 'unknown' }), raw_status: state, type: '' });
      });
      for (const kind of Object.values(LISTS)) {
        if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`${config.id}: no ${kind}s with a state in the "official" response`);
      }
      // Different runs can share a name: mostly in different sectors, but Pal has a blue and a red Coll de la Botella.
      return items.map(({ type, ...i }) => {
        const same = items.filter((o) => o.kind === i.kind && canonicalName(o.source_name) === canonicalName(i.source_name));
        if (same.length === 1) return i;
        const detail = same.filter((o) => o.sector === i.sector).length === 1 ? i.sector : `${i.sector}, ${type}`;
        return { ...i, source_name: `${i.source_name} (${detail})` };
      });
    },

    /** "Last update: Mon, 28/12/2026 - 13:34", in the resort's time. */
    sourceChangedAt(raw, config) {
      const text = clean(load(raw, config.id)('.board-panel__subtitle').first().text());
      const m = /(\d{2})\/(\d{2})\/(\d{4}) - (\d{2}:\d{2})/.exec(text);
      return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:00` : undefined;
    },
  } satisfies StatusAdapter;
}
