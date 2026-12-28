import { clean, hoursOf, onlyFromToday, withStates, type State } from '../_shared/japanese-pages.ts';
import { localDate } from '../../scripts/lib/schedule.ts';
import type { RawResponses, SourceItem, StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the JSON behind https://rusutsu.com/en/lift-and-trail-status/. It's in Japanese; that page's scripts have the
// English names by key and what the states mean. They show any other state as closed, and here it's unknown.

const LIFT_STATES: Record<string, State> = {
  運転中: { status: 'open' },
  減速運転: { status: 'open', basis: 'running slowly' },
  運行待ち: { status: 'closed', basis: 'on standby' },
  待機調査中: { status: 'closed', basis: 'temporarily suspended' },
  '運休/本日営業終了': { status: 'closed' },
};
const TRAIL_STATES: Record<string, State> = {
  オープン: { status: 'open' },
  一部規制あり: { status: 'open', basis: 'partly open' },
  クローズ: { status: 'closed' },
};
/** Without the feed's "parking" and "trail", which are a car park and summer walks. */
const SECTORS = { west: 'West Mountain', east: 'East Mountain', isola: 'Mount Isola', spark: 'Snow parks', kpark: 'Kids parks' };
const NAMES: Record<string, string> = {
  wg: 'Yotei Gondola',
  w1q: 'West No.1 Quad Lift',
  w2q: 'West No.2 Quad Lift',
  wtp: 'West Tiger Pair Lift',
  eg1: 'East No.1 Gondola',
  eg2: 'East No.2 Gondola',
  eq: 'East Quad Lift',
  e1p: 'East No.1 Pair Lift',
  e2p: 'East No.2 Pair Lift',
  tp: 'Tower Pair Lift',
  ig: 'Isola Gondola',
  a1p: 'Across No.1 Pair Lift',
  a2p: 'Across No.2 Pair Lift',
  i1q: 'Isola No.1 Quad Lift',
  i2q: 'Isola No.2 Quad Lift',
  i3q: 'Isola No.3 Quad Lift',
  i4qq: 'Isola No.4 Quad Lift',
  i5p: 'Isola No.5 Pair Lift',
  'wm-fm': 'Family',
  'wm-wl': 'White Lover',
  'wm-bu': 'Bambi - Upper Zone',
  'wm-bl': 'Bambi - Lower Zone',
  'wm-ev': 'Eva',
  'wm-el': 'Elite',
  'wm-n': 'Natural',
  'wm-tg': 'Tiger',
  'wm-rbu': 'Rainbow - Upper Zone',
  'wm-rbm': 'Rainbow - Middle Zone',
  'wm-rbl': 'Rainbow - Lower Zone',
  'wm-dm': 'Dynamic',
  'wm-su': 'Sky - Upper Zone',
  'wm-sl': 'Sky - Lower Zone',
  'wm-gu': 'Giant - Upper Zone',
  'wm-gl': 'Giant - Lower Zone',
  'em-ev': 'East Vivaldi',
  'em-et': 'Easy Trail',
  'em-fb': 'Fuboru',
  'em-etu': 'East Tignes - Upper Zone',
  'em-etl': 'East Tignes - Lower Zone',
  'em-se': 'Super East',
  'em-aa': 'Across A',
  'em-ab': 'Across B',
  'em-j': 'Joint',
  'mi-fu': 'Furikozawa - Upper Zone',
  'mi-fm': 'Furikozawa - Middle Zone',
  'mi-fl': 'Furikozawa - Lower Zone',
  'mi-igu': 'Isola Grand - Upper Zone',
  'mi-igm': 'Isola Grand - Middle Zone',
  'mi-igl': 'Isola Grand - Lower Zone',
  'mi-ia': 'Isola A',
  'mi-ib': 'Isola B',
  'mi-ic': 'Isola C',
  'mi-id': 'Isola D',
  'mi-idb': 'Isola D Bypass',
  'mi-isb': 'Isola Summit Bypass',
  'mi-igb': 'Isola Grand Bypass',
  'mi-sbau': 'Steamboat A - Upper Zone',
  'mi-sbal': 'Steamboat A - Lower Zone',
  'mi-sbbu': 'Steamboat B - Upper Zone',
  'mi-sbbm': 'Steamboat B - Middle Zone',
  'mi-sbbl': 'Steamboat B - Lower Zone',
  'mi-r1': 'Rusutsu No. 1',
  'mi-hc': 'Heavenly Canyon',
  'mi-hs': 'Heavenly Spirit',
  'mi-hv': 'Heavenly View',
  'mi-hra': 'Heavenly Ridge A',
  'mi-hrb': 'Heavenly Ridge B',
  'mi-ht': 'Heavenly Trail',
  'sp-scp': 'Side Country Park',
  'sp-fp': 'Freedom Park',
  'sp-dp': 'Debut Park',
  'kp-csp': "Samurai Kid's Park",
  'kp-csc': 'Crayon Shinchan Cross',
  'kp-cst': 'Crayon Shinchan Treerun',
};

interface Entry {
  nm: string;
  k: string;
  stat: string;
}
interface Feed {
  /** Seconds since 1970. */
  other: { update: string };
  lift: (Entry & Record<'sh' | 'sm' | 'eh' | 'em', string>)[];
  trail: Record<keyof typeof SECTORS, Entry[]>;
}

function feed(raw: RawResponses): Feed {
  if (!raw.official) throw new Error('rusutsu: missing "official" response');
  return JSON.parse(raw.official) as Feed;
}

const changedAt = (f: Feed) => (Number(f.other?.update) ? new Date(Number(f.other.update) * 1000) : undefined);

const item = (e: Entry, states: Record<string, State>) => ({
  source_id: e.k,
  source_name: NAMES[e.k] ?? clean(e.nm),
  ...(states[clean(e.stat)] ?? { status: 'unknown' as const }),
  raw_status: clean(e.stat),
});

const adapter: StatusAdapter = {
  sourceChangedAt: (raw) => changedAt(feed(raw))?.toISOString(),
  parse(raw, config, _failed, today) {
    const f = feed(raw);
    const lifts = f.lift.map((e): SourceItem => {
      // 0:00-0:00 stands for no hours, and is no range.
      const hours = hoursOf(`${e.sh}:${e.sm.padStart(2, '0')}-${e.eh}:${e.em.padStart(2, '0')}`);
      return { kind: 'lift', ...item(e, LIFT_STATES), ...(hours ? { hours } : {}) };
    });
    const runs = Object.entries(SECTORS).flatMap(([key, sector]) =>
      f.trail[key as keyof typeof SECTORS].map((e): SourceItem => ({ kind: 'run', ...item(e, TRAIL_STATES), sector })),
    );
    const changed = changedAt(f);
    return onlyFromToday(
      [...withStates(lifts, 'rusutsu: lifts'), ...withStates(runs, 'rusutsu: trails')],
      changed && localDate(changed, config.timezone!),
      today,
    );
  },
};

export default adapter;
