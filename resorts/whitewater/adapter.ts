import type { ItemStatus, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON behind https://whitewatermountainresort.com/lift-grooming-status:
//   { update_date, lifts: { <group>: { key, label, runs: { <slug>: { key, label } } } } }
// The group "terrain" has the lifts and "avalanche" the avalanche closures. The other groups are the runs of one lift each,
// with only their grooming. That doesn't say whether a run is open (Glory's are "Freshly Groomed" while its chair is
// closed), so those runs are unknown. The feed has slugs; the page writes the names.

interface State {
  key?: string;
  label?: string;
}
interface Feed {
  update_date?: string;
  lifts?: Record<string, State & { runs?: Record<string, State> }>;
}

const LIFT_STATES: Record<string, { status: ItemStatus; basis?: string }> = {
  open: { status: 'open' },
  closed: { status: 'closed' },
  standby: { status: 'closed', basis: 'on standby' },
};

// The page's headings. The Nordic trails are left out: they aren't ski runs.
const AREAS: Record<string, string> = { silver_king_lift: 'Raven', summit_lift: 'Summit', glory_ridge_lift: 'Glory' };

const NAMES: Record<string, string> = {
  racers_line: "Racer's Line",
  nickel_dime: 'Nickel & Dime',
  upper_goats: "Upper Goat's",
  lower_goats: "Lower Goat's",
  upper_goats_ski_way: "Upper Goat's Ski Way",
  lower_goats_ski_way: "Lower Goat's Ski Way",
  goats_ski_out: "Goat's Ski Out",
};
const nameOf = (slug: string) => NAMES[slug] ?? slug.split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

function feed(raw: Record<string, string>): Feed {
  if (!raw.official) throw new Error('whitewater: missing "official" response');
  return JSON.parse(raw.official) as Feed;
}

const adapter: StatusAdapter = {
  parse(raw) {
    const groups = feed(raw).lifts ?? {};
    const lifts = Object.entries(groups.terrain?.runs ?? {}).map(([slug, s]): SourceItem => ({
      kind: 'lift',
      source_name: nameOf(slug),
      ...(LIFT_STATES[s.key ?? ''] ?? { status: 'unknown' }),
      raw_status: s.label ?? '',
    }));
    const runs = new Map<string, SourceItem>();
    for (const [group, sector] of Object.entries(AREAS)) {
      for (const [slug, s] of Object.entries(groups[group]?.runs ?? {})) {
        const label = s.label ?? '';
        const basis = `the resort only says how it's groomed: ${label.toLowerCase()}`;
        runs.set(slug, { kind: 'run', source_name: nameOf(slug), status: 'unknown', raw_status: label, sector, ...(label ? { basis } : {}) });
      }
    }
    // A run in both lists (Lower Motherlode) takes its state from the closures.
    for (const [slug, s] of Object.entries(groups.avalanche?.runs ?? {})) {
      const status: ItemStatus = s.key === 'open' || s.key === 'closed' ? s.key : 'unknown';
      const sector = runs.get(slug)?.sector;
      runs.set(slug, { kind: 'run', source_name: nameOf(slug), status, raw_status: s.label ?? '', basis: 'from the avalanche closures', ...(sector ? { sector } : {}) });
    }
    if (!lifts.length || !runs.size) throw new Error(`whitewater: parsed ${lifts.length} lifts and ${runs.size} runs; expected both > 0`);
    return [...lifts, ...runs.values()];
  },

  /** "Updated on Dec 28, 2026 at 05:58" */
  sourceChangedAt(raw) {
    const m = /([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) at (\d{2}:\d{2})/.exec(feed(raw).update_date ?? '');
    const month = m ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[1]) / 3 + 1 : 0;
    return m && month >= 1 ? `${m[3]}-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}T${m[4]}:00` : undefined;
  },
};

export default adapter;
