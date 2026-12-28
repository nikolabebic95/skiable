// The Lumiplan bulletin of French ski resorts: https://bulletinv3.lumiplan.pro/bulletin.php?station=<slug>&lang=fr&isSoir=false
//
// `isSoir=false` asks for the day's own states, as the resorts' sites do. The evening edition (`isSoir=true`) is the forecast
// for the next morning and draws every planned item as open, so it's refused; its extra line .intro_maj_nuit gives it away.
//
// The page is server-rendered. .bloc_pistes_remontees has one .meteo_card per sector, where a .POI_title starts each group
// of .POI_info items. An item has its name, often its hours, and two pictures whose file names say what it is
// (image/type/DOWNHILL_SKIING_RED.svg) and how it is (image/etats/lp_runway_trail_opened.svg). Items that are neither a
// lift nor a piste (snow parks, cross-country, walks, restaurants, ticket offices) are left out, as in the page's own totals.
//
// States, by the page's legend:
//   opened     "Ouvert"       -> open
//   scheduled  "Prévision"    -> closed: planned, not open yet
//   delayed    "Retardé"      -> closed: opening late
//   on_hold    "Arrêt"        -> closed: stopped
//   closed     "Fermé"        -> closed
//   out_period "Hors période" -> closed
//   anything else             -> unknown
//
// The totals at the top of the page can be higher than the number of open items: they count planned and some delayed ones too.
// "Mis à jour le" is the time the page was made for this request, not of the last change, so it isn't used.
import * as cheerio from 'cheerio';
import type { ItemKind, ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';
import { parseTimeRange } from '../../scripts/lib/hours.ts';
import { canonicalName } from '../../scripts/lib/match.ts';

const LIFTS = 'Remontées Mécaniques';
const STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  opened: { status: 'open' },
  scheduled: { status: 'closed', basis: 'planned to open' },
  delayed: { status: 'closed', basis: 'opening delayed' },
  on_hold: { status: 'closed', basis: 'stopped' },
  closed: { status: 'closed' },
  out_period: { status: 'closed', basis: 'out of season' },
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function kindOf(group: string, type: string): ItemKind | undefined {
  if (group === LIFTS) return 'lift';
  return type.startsWith('DOWNHILL_SKIING') ? 'run' : undefined;
}

/** The adapter for a resort whose `lumiplan` source is its bulletin. `sectors` keeps only those of the page's sectors, for a
 *  bulletin that covers more than the resort. */
export function lumiplanAdapter({ sectors }: { sectors?: string[] } = {}) {
  return {
    parse(raw, config) {
      if (!raw.lumiplan) throw new Error(`${config.id}: missing "lumiplan" response`);
      const $ = cheerio.load(raw.lumiplan);
      if ($('.intro_maj_nuit').length) throw new Error(`${config.id}: got the evening forecast instead of the day's bulletin`);
      const items: SourceItem[] = [];
      const seen = new Set<string>();
      $('.bloc_pistes_remontees .meteo_card').each((_, card) => {
        // A bulletin for several operators has the title in two parts, "Megève -" and "ROCHEBRUNE".
        const sector = clean($(card).find('.bloc_title_text').toArray().map((el) => $(el).text()).join(' '));
        seen.add(sector);
        if (sectors && !sectors.includes(sector)) return;
        let group = '';
        $(card)
          .find('.POI_title, .POI_info')
          .each((_, el) => {
            if ($(el).is('.POI_title')) {
              group = clean($(el).find('.title').first().text());
              return;
            }
            const type = /([^/]+)\.svg$/.exec($(el).find('img.img_type').attr('src') ?? '')?.[1] ?? '';
            const kind = kindOf(group, type);
            if (!kind) return;
            const picture = /([^/]+)\.svg$/.exec($(el).find('img[alt="statut ouverture"]').attr('src') ?? '')?.[1] ?? '';
            const state = picture.replace(/^lp_runway_trail_/, '');
            const hours = parseTimeRange(clean($(el).find('.heure').text()));
            items.push({
              kind,
              source_name: clean($(el).find('.nom').first().text()),
              ...(STATES[state] ?? { status: 'unknown' }),
              raw_status: state,
              sector,
              ...(hours && { hours }),
            });
          });
      });
      const missing = sectors?.filter((s) => !seen.has(s)) ?? [];
      if (missing.length) throw new Error(`${config.id}: no sector "${missing.join('", "')}" in the "lumiplan" response`);
      for (const kind of ['run', 'lift'] as const) {
        if (!items.some((i) => i.kind === kind && i.status !== 'unknown')) throw new Error(`${config.id}: no ${kind}s with a state in the "lumiplan" response`);
      }
      // Different items can share a name; the sector tells them apart.
      const nameOf = (i: SourceItem) => `${i.kind}:${canonicalName(i.source_name)}`;
      const uses = new Map<string, number>();
      for (const i of items) uses.set(nameOf(i), (uses.get(nameOf(i)) ?? 0) + 1);
      return items.map((i) => (uses.get(nameOf(i))! > 1 ? { ...i, source_name: `${i.source_name} (${i.sector})` } : i));
    },
  } satisfies StatusAdapter;
}
