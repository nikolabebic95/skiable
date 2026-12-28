// One page over all match reports, showing where to look first. Pure functions: ../match-overview.ts reads and writes the files.
import { canonicalName, isCandidate, normalizeRef, refVariants, similarity, type MapFeature, type MatchReport } from './match.ts';
import type { ItemKind, MatchingOverrides, ResortIndexEntry, ResortStatus } from './types.ts';

/**
 * Why a run or lift on the map is grey:
 *  unmatched    the source has items of this kind that matched nothing, so it may be one of those
 *  not_listed   the source doesn't list it: all of its items of this kind are accounted for
 *  no_state     the source lists it without saying whether it's open
 *  left_out     matching.yaml ignores a source item of this name, with a reason
 */
export type GreyReason = 'unmatched' | 'not_listed' | 'no_state' | 'left_out';

export interface GreyFeature {
  kind: ItemKind;
  name: string;
  osm: string;
  /** `<latitude>,<longitude>,<zoom>`, for the app's ?at= link. */
  at: string;
  why: GreyReason;
  /** Only part of it is grey: another stretch with the same name and number has a status. */
  part?: true;
}

export interface OverviewResort {
  id: string;
  name: string;
  country: string;
  /** failed: no fresh status at all; partly_failed: some sources failed; no_source: none that we can read. */
  state: 'ok' | 'failed' | 'partly_failed' | 'no_source';
  failure?: string;
  reported_at?: string;
  /** Named or numbered runs and lifts on the map; stretches with the same name and number count once. */
  on_map: Record<ItemKind, number>;
  /** Items the source lists. */
  listed: Record<ItemKind, number>;
  grey: GreyFeature[];
  /** Grey features without a name or number, and grey areas of a run whose line has a status. */
  grey_unnamed: number;
  unmatched: { kind: ItemKind; name: string; reason: string; was_matched?: true; maybe?: { name: string; at: string } }[];
  ignored: { kind: ItemKind; name: string; reason: string }[];
  stale: string[];
  changes?: { newly_grey: string[]; no_longer_grey: string[]; newly_unmatched: string[]; no_longer_unmatched: string[] };
}

export interface Overview {
  generated_at: string;
  previous_at?: string;
  resorts: OverviewResort[];
}

export interface OverviewInput {
  resort: Pick<ResortIndexEntry, 'id' | 'name' | 'country'>;
  features: (MapFeature & { geometry: { type: string; coordinates: unknown } })[];
  overrides: MatchingOverrides;
  status?: ResortStatus;
  report?: MatchReport;
}

/** How alike two names must be to suggest that they mean the same run or lift. */
const HINT_MIN = 0.6;
const PLACE_ZOOM = 15.5;

const label = (x: { name?: string; ref?: string }) => [x.ref && `[${x.ref}]`, x.name].filter(Boolean).join(' ');
const sourceLabel = (x: { source_name: string; source_id?: string }) =>
  // Long ids are the website's internal ones and say nothing to a person.
  label({ name: x.source_name, ref: x.source_id && x.source_id.length <= 5 ? x.source_id : undefined });

function place(geometry: { coordinates: unknown }): string {
  let ring = geometry.coordinates as any[];
  while (Array.isArray(ring[0]?.[0])) ring = ring[0];
  const [lon, lat] = ring[Math.floor(ring.length / 2)] as [number, number];
  return `${+lat.toFixed(5)},${+lon.toFixed(5)},${PLACE_ZOOM}`;
}

export function overviewOf({ resort, features, overrides, status, report }: OverviewInput): OverviewResort {
  const candidates = features.filter((f) => f.in_resort && isCandidate(f));
  const keyOf = (f: MapFeature) => `${f.kind}:${label(f)}`;
  const count = (keys: Iterable<string>) => {
    const all = [...keys];
    return { run: all.filter((k) => k.startsWith('run:')).length, lift: all.filter((k) => k.startsWith('lift:')).length };
  };
  const out: OverviewResort = {
    id: resort.id,
    name: resort.name,
    country: resort.country,
    state: 'ok',
    reported_at: report?.generated_at,
    on_map: count(new Set(candidates.filter((f) => label(f)).map(keyOf))),
    listed: { run: report?.runs.total ?? 0, lift: report?.lifts.total ?? 0 },
    grey: [],
    grey_unnamed: 0,
    unmatched: [],
    ignored: [],
    stale: [],
  };
  if (status?.no_source) return { ...out, state: 'no_source' };
  if (!status || !status.ok || status.failed_at || !report) {
    return { ...out, state: 'failed', failure: status?.error ?? (status ? 'no match report' : 'no status file') };
  }
  if (report.failed_sources?.length) Object.assign(out, { state: 'partly_failed', failure: report.failed_sources.join('; ') });

  const stateOf = (f: MapFeature) => {
    const i = f.osm.map((o) => status.by_osm[o]).find((n) => n !== undefined);
    return i === undefined ? undefined : status.items[i].status;
  };
  const coloured = new Set(candidates.filter((f) => ['open', 'closed'].includes(stateOf(f) ?? '')).map(keyOf));
  const ignored = status.items
    .filter((e) => e.match === 'ignored')
    .map((e) => ({
      kind: e.kind,
      name: sourceLabel(e),
      source_name: e.source_name,
      reason: String(overrides.ignore?.[`${e.kind}:${e.source_id}`] ?? overrides.ignore?.[`${e.kind}:${e.source_name}`] ?? ''),
    }));
  out.ignored = ignored.map(({ kind, name, reason }) => ({ kind, name, reason }));

  const grey = new Map<string, GreyFeature & { feature: MapFeature }>();
  for (const f of candidates) {
    const state = stateOf(f);
    if (state === 'open' || state === 'closed') continue;
    const key = keyOf(f);
    if (!label(f) || (f.geometry.type.endsWith('Polygon') && coloured.has(key))) {
      out.grey_unnamed++;
      continue;
    }
    if (grey.has(key)) continue;
    const leftOut = ignored.some((i) => i.kind === f.kind && f.name && canonicalName(i.source_name) === canonicalName(f.name));
    const why = state === 'unknown' ? 'no_state' : leftOut ? 'left_out' : report.unmatched.some((u) => u.kind === f.kind) ? 'unmatched' : 'not_listed';
    grey.set(key, {
      kind: f.kind,
      name: label(f),
      osm: f.osm.find((o) => !o.startsWith('relation/')) ?? f.osm[0],
      at: place(f.geometry),
      why,
      ...(coloured.has(key) ? { part: true as const } : {}),
      feature: f,
    });
  }

  const regressed = new Set(report.regressions?.map((r) => r.key));
  out.unmatched = report.unmatched.map((u) => {
    const ref = normalizeRef(u.source_id);
    const best = [...grey.values()]
      .filter((g) => g.kind === u.kind && g.why === 'unmatched')
      .map((g) => ({
        g,
        score: ref && refVariants(g.feature).includes(ref) ? 1 : g.feature.name ? similarity(canonicalName(u.source_name), canonicalName(g.feature.name)) : 0,
      }))
      .sort((a, b) => b.score - a.score)[0];
    return {
      kind: u.kind,
      name: sourceLabel(u),
      reason: u.reason,
      ...(regressed.has(`${u.kind}:${u.source_id ?? u.source_name}`) ? { was_matched: true as const } : {}),
      ...(best && best.score >= HINT_MIN ? { maybe: { name: best.g.name, at: best.g.at } } : {}),
    };
  });
  out.grey = [...grey.values()]
    .map(({ feature: _, ...g }) => g)
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, 'en', { numeric: true }));

  out.stale = report.stale_override_osm_ids.map((s) => `${s.key} → ${s.osm}`);
  return out;
}

/** What changed since the previous overview. A resort whose source failed then or now isn't compared: that would only show the failure. */
export function withChanges(resorts: OverviewResort[], previous?: Overview): OverviewResort[] {
  const before = new Map(previous?.resorts.map((r) => [r.id, r]));
  const names = (xs: { kind: ItemKind; name: string }[]) => [...new Set(xs.map((x) => `${x.kind} ${x.name}`))];
  const minus = (a: string[], b: string[]) => a.filter((x) => !b.includes(x));
  return resorts.map((r) => {
    const p = before.get(r.id);
    if (r.state !== 'ok' || p?.state !== 'ok') return r;
    const [grey, wasGrey, unmatched, wasUnmatched] = [r.grey, p.grey, r.unmatched, p.unmatched].map(names);
    return {
      ...r,
      changes: {
        newly_grey: minus(grey, wasGrey),
        no_longer_grey: minus(wasGrey, grey),
        newly_unmatched: minus(unmatched, wasUnmatched),
        no_longer_unmatched: minus(wasUnmatched, unmatched),
      },
    };
  });
}

/**
 * How much there is to look at. Unmatched items and overrides that point at nothing are matching problems. A grey name
 * counts a quarter, because often nobody can fix it, and after a failure it says nothing about the matching.
 */
export function problems(r: OverviewResort): number {
  const grey = r.state === 'ok' ? r.grey.filter((g) => g.why !== 'left_out').length : 0;
  return r.unmatched.length + r.stale.length + grey / 4;
}

// The catalog's tiers A, B and C are something else: how hard a resort's source is to read.
export const TIERS = ['top', 'likely', 'maybe', 'unlikely'] as const;
export type Tier = (typeof TIERS)[number];
const TIER_WEIGHT: Record<Tier, number> = { top: 8, likely: 4, maybe: 2, unlikely: 1 };

type TierRule = Tier | [Tier, string];

/** The local tiers file. `confirmed` and `proposed` are by resort id, `countries` by country code. */
export interface TiersFile {
  confirmed?: Record<string, TierRule> | null;
  proposed?: Record<string, TierRule> | null;
  countries?: Record<string, TierRule> | null;
}

export interface ResortTier {
  tier: Tier;
  reason: string;
  basis: 'confirmed' | 'proposed' | 'country';
}

export function tierOf(resort: Pick<OverviewResort, 'id' | 'country'>, file: TiersFile): ResortTier {
  const read = (rule: TierRule, basis: ResortTier['basis']): ResortTier => {
    const [tier, reason = ''] = Array.isArray(rule) ? rule : [rule];
    if (!TIERS.includes(tier)) throw new Error(`Tier "${tier}" must be one of ${TIERS.join(', ')}`);
    return { tier, reason, basis };
  };
  const confirmed = file.confirmed?.[resort.id];
  const proposed = file.proposed?.[resort.id];
  if (confirmed) {
    const c = read(confirmed, 'confirmed');
    return { ...c, reason: c.reason || (proposed ? read(proposed, 'proposed').reason : '') };
  }
  if (proposed) return read(proposed, 'proposed');
  // A resort across a border ("CH/IT") gets the higher tier of its countries.
  const byCountry = resort.country.split('/').flatMap((c) => (file.countries?.[c] ? [read(file.countries[c], 'country')] : []));
  return byCountry.sort((a, b) => TIER_WEIGHT[b.tier] - TIER_WEIGHT[a.tier])[0] ?? { tier: 'unlikely', reason: `no rule for ${resort.country}`, basis: 'country' };
}

/** Most worth looking at first. The logarithm lets one problem in a top resort beat a hundred in an unlikely one. */
export function ranked(overview: Overview, tiers?: TiersFile): { r: OverviewResort; tier?: ResortTier }[] {
  return overview.resorts
    .map((r) => {
      const tier = tiers && tierOf(r, tiers);
      const weight = tier ? TIER_WEIGHT[tier.tier] : 1;
      return { r, tier, weight, score: weight * Math.log2(1 + problems(r)) };
    })
    .sort((a, b) => b.score - a.score || b.weight - a.weight || a.r.name.localeCompare(b.r.name))
    .map(({ r, tier }) => ({ r, tier }));
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

const WHY: Record<GreyReason, string> = {
  unmatched: 'May be one of the unmatched items above',
  not_listed: "The source doesn't list it",
  no_state: "The source lists it, but not whether it's open",
  left_out: 'Left out on purpose in matching.yaml (see the reasons below)',
};

const STATE = { failed: 'SOURCE FAILED', partly_failed: 'PART OF THE SOURCE FAILED', no_source: 'no live status' } as const;

function resortHtml(r: OverviewResort, tier: ResortTier | undefined, root: string, position: number): string {
  const link = (text: string, at: string) => `<a href="${esc(root)}?at=${at}" target="_blank" rel="noopener">${esc(text)}</a>`;
  const c = r.changes;
  const changed = c && [
    ...c.newly_unmatched.map((x) => `newly unmatched: ${esc(x)}`),
    ...c.newly_grey.map((x) => `newly grey: ${esc(x)}`),
    ...c.no_longer_unmatched.map((x) => `no longer unmatched: ${esc(x)}`),
    ...c.no_longer_grey.map((x) => `no longer grey: ${esc(x)}`),
  ];
  const worse = c ? c.newly_unmatched.length + c.newly_grey.length : 0;
  const better = c ? c.no_longer_unmatched.length + c.no_longer_grey.length : 0;
  const grey = (k: ItemKind) => r.grey.filter((g) => g.kind === k).length;
  const known = r.state === 'ok' || r.state === 'partly_failed';
  const parts: string[] = [`<p><a href="${esc(root)}?resort=${encodeURIComponent(r.id)}" target="_blank" rel="noopener">Open on the map</a></p>`];
  if (tier) parts.push(`<p>Tier <b>${tier.tier}</b> (${tier.basis === 'confirmed' ? 'confirmed' : tier.basis === 'proposed' ? 'proposed, not confirmed' : 'default for its country, not confirmed'}): ${esc(tier.reason)}</p>`);
  if (r.state === 'failed') parts.push(`<p class="bad">The last fetch failed, so its matching wasn't checked: ${esc(r.failure!)}</p>`);
  if (r.state === 'partly_failed') parts.push(`<p class="bad">Grey runs and lifts here may only be grey because this failed: ${esc(r.failure!)}</p>`);
  if (r.state === 'no_source') parts.push('<p>The resort publishes no live status that we can read, so everything is grey. Nothing is wrong.</p>');
  for (const k of ['run', 'lift'] as const) {
    if (known && !r.listed[k] && r.on_map[k]) parts.push(`<p class="warn">The source lists no ${k}s at all.</p>`);
  }
  if (r.unmatched.length) {
    parts.push(
      `<h3>On the website, not found on the map (${r.unmatched.length})</h3>`,
      list(r.unmatched.map((u) => `${u.kind} <b>${esc(u.name)}</b>${u.was_matched ? ' <span class="bad">matched last time</span>' : ''}${u.maybe ? `, perhaps ${link(u.maybe.name, u.maybe.at)}` : ''} <small>${esc(u.reason)}</small>`)),
    );
  }
  for (const why of ['unmatched', 'no_state', 'not_listed', 'left_out'] as const) {
    const gs = r.grey.filter((g) => g.why === why);
    if (!gs.length) continue;
    parts.push(
      `<h3>Grey on the map: ${why === 'unmatched' ? WHY[why].toLowerCase() : WHY[why]} (${gs.length})</h3>`,
      list(gs.map((g) => `${g.kind} ${link(g.name, g.at)}${g.part ? ' (only part of it is grey)' : ''} <small>${esc(g.osm)}</small>`)),
    );
  }
  if (r.stale.length) parts.push(`<h3>matching.yaml points at things that are no longer on the map (${r.stale.length})</h3>`, list(r.stale.map(esc)));
  if (r.ignored.length) {
    parts.push(`<h3>Website items left out on purpose (${r.ignored.length})</h3>`, list(r.ignored.map((i) => `${i.kind} ${esc(i.name)}: ${esc(i.reason || 'no reason given')}`)));
  }
  if (r.grey_unnamed) parts.push(`<p>${plural(r.grey_unnamed, 'more grey piece')} without a name, or drawn as the area of a run that has a status. Not counted.</p>`);
  if (changed?.length) parts.push(`<h3>Changed since the last report</h3>`, list(changed));
  const facts = known
    ? [
        `grey: ${grey('run')} of ${plural(r.on_map.run, 'run')}, ${grey('lift')} of ${plural(r.on_map.lift, 'lift')}`,
        `<span${r.unmatched.length ? ' class="warn"' : ''}>${r.unmatched.length} unmatched</span>`,
        ...(r.stale.length ? [`<span class="warn">${plural(r.stale.length, 'dead override')}</span>`] : []),
        ...(!c ? ['not compared'] : worse || better ? [`<span class="${worse ? 'bad' : 'good'}">${worse} worse, ${better} better</span>`] : ['no change']),
      ]
    : [`${plural(r.on_map.run, 'run')}, ${plural(r.on_map.lift, 'lift')} on the map`];
  return `<details id="${esc(r.id)}"><summary><b>${position}. ${esc(r.name)}</b> ${esc(r.country)}${tier ? ` <span class="tier ${tier.tier}">${tier.tier}${tier.basis === 'confirmed' ? '' : '?'}</span>` : ''}${
    r.state === 'ok' ? '' : ` <span class="${r.state === 'no_source' ? 'muted' : 'bad'}">${STATE[r.state]}</span>`
  }<br><small>${facts.join(' · ')}</small></summary>${parts.join('\n')}</details>`;
}

/** The page. `root` is the app's address, ending in a slash. */
export function overviewHtml(overview: Overview, root: string, tiers?: TiersFile): string {
  const rows = ranked(overview, tiers);
  const failed = rows.filter(({ r }) => r.state === 'failed' || r.state === 'partly_failed');
  const time = (iso: string) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Skiable matching overview</title>
<style>
body{font:16px/1.45 system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem;color:#111;background:#fff}
details{border-top:1px solid #ccc;padding:.5rem 0}summary{cursor:pointer}h3{font-size:1rem;margin:1rem 0 .25rem}ul{margin:.25rem 0;padding-left:1.25rem}
small,.muted{color:#555}.bad{color:#c40000;font-weight:600}.warn{color:#b25e00;font-weight:600}.good{color:#0a7d28}
.tier{border:1px solid;border-radius:1rem;padding:0 .5rem;font-size:.85rem}.top{color:#c40000}.likely{color:#b25e00}.maybe{color:#0b3d91}.unlikely{color:#555}
.box{border:2px solid #c40000;padding:.5rem 1rem}
</style>
<h1>Matching overview</h1>
<p>${plural(rows.length, 'resort')}, made ${time(overview.generated_at)}, ${overview.previous_at ? `compared with the report of ${time(overview.previous_at)}` : 'with no earlier report to compare with'}. The ones most worth looking at come first${tiers ? ', by tier and number of problems together. A tier with a question mark is not confirmed' : ''}. Open one to see the names; each link shows its place on the map.</p>
<p class="muted">The report shows how it was at that time. A website that names things differently while the lifts are running can match worse during the day.</p>
${failed.length ? `<div class="box"><b class="bad">A source failed for ${plural(failed.length, 'resort')}.</b> Grey runs there are not a matching problem.${list(failed.map(({ r }) => `<a href="#${esc(r.id)}">${esc(r.name)}</a>: ${esc(r.failure ?? '')}`))}</div>` : '<p class="good">No source failed.</p>'}
${rows.map(({ r, tier }, i) => resortHtml(r, tier, root, i + 1)).join('\n')}
</html>
`;
}
