// Joins status-source items to OpenSkiData features via upstream OpenStreetMap ids.
// Order: hand overrides (matching.yaml) > piste number/ref > exact normalized name > fuzzy name.
import type { ItemKind, MatchingOverrides, SourceItem, StatusEntry } from './types.ts';

export interface MapFeature {
  kind: ItemKind;
  osm: string[];
  name?: string;
  ref?: string;
  in_resort: boolean;
  /** OpenSkiData run uses (downhill, nordic, skitour, ...). */
  uses?: string[];
}

/** Status sources list downhill pistes, ski routes and lifts; nordic loops share piste numbers. */
export function isCandidate(f: MapFeature): boolean {
  return f.kind === 'lift' || !f.uses?.length || f.uses.some((u) => u === 'downhill' || u === 'skitour');
}

export interface UnmatchedInfo {
  kind: ItemKind;
  source_name: string;
  source_id?: string;
  reason: string;
  closest?: { name: string; osm: string; score: number };
}

export interface MatchReport {
  resort: string;
  generated_at: string;
  runs: { total: number; matched: number; ignored: number };
  lifts: { total: number; matched: number; ignored: number };
  by_method: Record<StatusEntry['match'], number>;
  unmatched: UnmatchedInfo[];
  /** Override keys that did not correspond to any current source item. */
  unused_overrides: string[];
  /** Override OSM ids that no longer exist in the map extract. */
  stale_override_osm_ids: { key: string; osm: string }[];
  /** In-resort map features (with a name or ref) that no source item maps to. */
  features_without_status: { kind: ItemKind; osm: string; name?: string; ref?: string }[];
  /** Items matched in the previous report that are now unmatched. */
  regressions?: { key: string; was: string[] }[];
  /** Optional sources that failed, and why: what they would have reported is missing, not badly matched. */
  failed_sources?: string[];
  /** Matching per item key (auto + override), as published in matching.auto.json. */
  matches: Record<string, { osm: string[]; method: StatusEntry['match'] }>;
  /** Human-readable view of the matches: source item -> map feature labels. */
  matched: { key: string; method: StatusEntry['match']; map: string[] }[];
}

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'dj', е: 'e', ж: 'z', з: 'z', и: 'i', ј: 'j', к: 'k', л: 'l', љ: 'lj',
  м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c',
  џ: 'dz', ш: 's', й: 'j', ы: 'y', э: 'e', ю: 'ju', я: 'ja', ё: 'e', ь: '', ъ: '',
};

/** Everything that isn't kept in a normalized name. Japanese is kept: without it "第1ゲレンデ" would be just "1". */
const DROPPED = /[^a-z0-9\u3041-\u30fa\u30fc-\u30ff\u3400-\u9fff]+/g;

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u0400-\u04ff]/g, (c) => CYRILLIC[c] ?? c)
    .replace(/ß/g, 'ss')
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(DROPPED, ' ')
    .trim();
}

const ROMAN: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8' };
const FILLER = new Set(['section', 'sektion', 'teil', 'part']);

/** Name for comparison: normalized, Roman numerals as digits, filler words dropped. */
export function canonicalName(s: string): string {
  return normalizeName(s)
    .split(' ')
    .filter((t) => !FILLER.has(t))
    .map((t) => ROMAN[t] ?? t)
    .join(' ');
}

/** Name parts that only say which stretch or side of a run or lift is meant: "GS - Lower" isn't every other "... - Lower". */
const STRETCH = new Set(['upper', 'middle', 'mid', 'lower', 'north', 'south', 'east', 'west']);

const UMLAUTS: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue' };

/**
 * OSM names are often bilingual ("Дубока 2, Duboka 2"), carry alternatives ("A / B", "Saletei (Maria)") or lead
 * with the piste number ("54 Pra di Tori", "[4] Gardeccia"); sources may spell umlauts out ("Thoeni" for "Thöni").
 */
export function nameVariants(s: string | undefined): string[] {
  if (!s) return [];
  const parts = [s, ...s.split(/\s*[,;/()]\s*|\s+-\s+/)];
  const out = new Set<string>();
  for (const p of parts) {
    for (const v of [p, p.replace(/[äöüÄÖÜ]/g, (c) => UMLAUTS[c])]) {
      const c = canonicalName(v);
      if (!c || (p !== s && STRETCH.has(c))) continue;
      out.add(c);
      const unnumbered = c.replace(/^[a-z]?\d+[a-z]?\s+(?=[a-z])/, '');
      if (unnumbered !== c) out.add(unnumbered);
    }
  }
  return [...out];
}

function numbers(s: string): string {
  return (s.match(/\d+/g) ?? []).join(' ');
}

export function normalizeRef(s: string | undefined | null): string | undefined {
  if (s === undefined || s === null) return undefined;
  const n = normalizeName(String(s)).replace(/\s+/g, '').replace(/^0+(?=\d)/, '');
  return n || undefined;
}

const REF_LIKE = /^(?:(?:piste|skiroute|route|abfahrt|nr|no)\s*)?([a-z]?\d+[a-z]?)$/;

/**
 * All piste numbers a map feature carries. OpenSkiData joins the refs of every OSM way and
 * route relation a run belongs to ("The Challenge, Tirol-Runde, 125"); some runs carry the
 * number only in the name ("Skiroute 210", "107").
 */
export function refVariants(f: Pick<MapFeature, 'ref' | 'name'>): string[] {
  const out = new Set<string>();
  for (const part of String(f.ref ?? '').split(/\s*[,;]\s*/)) {
    const r = normalizeRef(part);
    if (r && /\d/.test(r) && r.length <= 6) out.add(r);
  }
  for (const part of String(f.name ?? '').split(/\s*[,;]\s*/)) {
    const m = REF_LIKE.exec(normalizeName(part));
    if (m) out.add(normalizeRef(m[1])!);
  }
  return [...out];
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  const t = ` ${s} `;
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

/** Sørensen–Dice coefficient on character bigrams, 0..1. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const A = bigrams(a), B = bigrams(b);
  let inter = 0, total = 0;
  for (const [g, n] of A) {
    inter += Math.min(n, B.get(g) ?? 0);
    total += n;
  }
  for (const n of B.values()) total += n;
  return total ? (2 * inter) / total : 0;
}

export function itemKeys(item: Pick<SourceItem, 'kind' | 'source_id' | 'source_name'>): string[] {
  const keys = [];
  if (item.source_id) keys.push(`${item.kind}:${item.source_id}`);
  keys.push(`${item.kind}:${item.source_name}`);
  return keys;
}

/** Stable key used in reports and matching.auto.json. */
export function itemKey(item: Pick<SourceItem, 'kind' | 'source_id' | 'source_name'>): string {
  return itemKeys(item)[0];
}

const FUZZY_MIN = 0.82;
const FUZZY_MARGIN = 0.06;

export function matchItems(
  resort: string,
  items: SourceItem[],
  features: MapFeature[],
  overrides: MatchingOverrides,
  previous?: MatchReport | null,
): { entries: StatusEntry[]; report: MatchReport } {
  const allOsm = new Set(features.flatMap((f) => f.osm));
  const candidatesOf = (k: ItemKind) => features.filter((f) => f.kind === k && isCandidate(f));
  const featuresByOsm = new Map<string, MapFeature[]>();
  for (const f of features) for (const o of f.osm) featuresByOsm.set(o, [...(featuresByOsm.get(o) ?? []), f]);
  const usedOverrides = new Set<string>();
  // OSM ids assigned by hand overrides are never also handed out by automatic matching.
  const claimed = new Set(Object.values(overrides.match ?? {}).flat());

  // Names shared by several source items of the same kind (e.g. Kopaonik lists each run
  // under its lift-area name) must not be name-matched: they'd all land on the same feature.
  // Unless they all report the same status (Val Gardena lists two pistes called "Sef"): then
  // every map feature of that name has that status, whichever item it really belongs to.
  const nameGroups = new Map<string, { count: number; statuses: Set<string> }>();
  for (const it of items) {
    const k = `${it.kind}:${canonicalName(it.source_name)}`;
    const g = nameGroups.get(k) ?? { count: 0, statuses: new Set<string>() };
    g.count++;
    g.statuses.add(it.status);
    nameGroups.set(k, g);
  }

  /**
   * OSM ids to publish for the matched features. Features also carry the ids of route relations
   * they belong to ("The Challenge" spans dozens of pistes), so publish only way ids, or
   * relation ids that every feature carrying them is part of this match.
   */
  const pick = (fs: MapFeature[]) => {
    const inResort = fs.filter((f) => f.in_resort);
    const chosen = new Set(inResort.length ? inResort : fs);
    const ids = new Set<string>();
    for (const f of chosen) {
      const ways = f.osm.filter((o) => !o.startsWith('relation/'));
      const own = ways.length ? ways : f.osm.filter((o) => featuresByOsm.get(o)!.every((g) => chosen.has(g)));
      for (const o of own) if (!claimed.has(o)) ids.add(o);
    }
    return [...ids];
  };

  const entries: StatusEntry[] = [];
  const unmatched: UnmatchedInfo[] = [];

  for (const it of items) {
    const base = { kind: it.kind, source_name: it.source_name, source_id: it.source_id, status: it.status, sector: it.sector, ...(it.basis ? { basis: it.basis } : {}), ...(it.hours ? { hours: it.hours } : {}), ...(it.source_key ? { source_key: it.source_key } : {}) };
    const keys = itemKeys(it);

    const ignoreKey = keys.find((k) => overrides.ignore && k in overrides.ignore);
    if (ignoreKey) {
      usedOverrides.add(ignoreKey);
      entries.push({ ...base, osm_ids: [], match: 'ignored' });
      continue;
    }
    const overrideKey = keys.find((k) => overrides.match && k in overrides.match);
    if (overrideKey) {
      usedOverrides.add(overrideKey);
      entries.push({ ...base, osm_ids: [...overrides.match![overrideKey]], match: 'override' });
      continue;
    }

    const candidates = candidatesOf(it.kind);

    const ref = normalizeRef(it.source_id);
    if (ref) {
      const hits = candidates.filter((f) => refVariants(f).includes(ref));
      const ids = pick(hits);
      if (ids.length) {
        entries.push({ ...base, osm_ids: ids, match: 'ref' });
        continue;
      }
    }

    const group = nameGroups.get(`${it.kind}:${canonicalName(it.source_name)}`);
    const ambiguous = !!group && group.count > 1 && group.statuses.size > 1;
    const srcNames = nameVariants(it.source_name);
    if (!ambiguous) {
      // A feature carrying the whole name beats one sharing only a part ("Furnes - Seceda" is not "Ortisei - Furnes").
      const full = canonicalName(it.source_name);
      let hits = candidates.filter((f) => nameVariants(f.name).includes(full));
      if (!hits.length) hits = candidates.filter((f) => nameVariants(f.name).some((n) => srcNames.includes(n)));
      const ids = pick(hits);
      if (ids.length) {
        entries.push({ ...base, osm_ids: ids, match: 'name' });
        continue;
      }
    }

    // Fuzzy: best distinct feature name must be clearly better than the runner-up, and numbers
    // in the names must agree ("Gletscherjet 1" is never "Gletscherjet 4").
    const scored = new Map<string, { score: number; fs: MapFeature[] }>();
    for (const f of candidates) {
      const pairs = nameVariants(f.name).flatMap((v) => srcNames.filter((s) => numbers(s) === numbers(v)).map((s) => similarity(s, v)));
      if (!pairs.length) continue;
      const score = Math.max(...pairs);
      const key = canonicalName(f.name!);
      const cur = scored.get(key);
      if (!cur) scored.set(key, { score, fs: [f] });
      else cur.fs.push(f);
    }
    const ranked = [...scored.entries()].sort((a, b) => b[1].score - a[1].score);
    const [best, second] = ranked;
    if (!ambiguous && best && best[1].score >= FUZZY_MIN && (!second || best[1].score - second[1].score >= FUZZY_MARGIN)) {
      const ids = pick(best[1].fs);
      if (ids.length) {
        entries.push({ ...base, osm_ids: ids, match: 'fuzzy' });
        continue;
      }
    }

    entries.push({ ...base, osm_ids: [], match: 'none' });
    let reason: string;
    if (ref && !candidates.some((f) => refVariants(f).length)) reason = `no ${it.kind} on the map has a ref/number; name did not match`;
    else if (ref) reason = `no ${it.kind} on the map has ref "${it.source_id}"${ambiguous ? ' (name shared by several source items with different statuses, not name-matched)' : ''}`;
    else if (ambiguous) reason = 'name shared by several source items with different statuses';
    else if (best && best[1].score >= FUZZY_MIN) reason = `ambiguous fuzzy match ("${best[0]}" vs "${second?.[0]}")`;
    else reason = 'no map feature with a similar name (missing in OpenStreetMap, or named differently)';
    unmatched.push({
      kind: it.kind,
      source_name: it.source_name,
      source_id: it.source_id,
      reason,
      closest: best ? { name: best[1].fs[0].name!, osm: best[1].fs[0].osm[0], score: +best[1].score.toFixed(2) } : undefined,
    });
  }

  const matchedOsm = new Set(entries.flatMap((e) => e.osm_ids));
  const count = (k: ItemKind) => {
    const es = entries.filter((e) => e.kind === k);
    return {
      total: es.length,
      matched: es.filter((e) => e.osm_ids.length > 0).length,
      ignored: es.filter((e) => e.match === 'ignored').length,
    };
  };
  const by_method = { override: 0, ref: 0, name: 0, fuzzy: 0, ignored: 0, none: 0 } as MatchReport['by_method'];
  for (const e of entries) by_method[e.match]++;

  const matches: MatchReport['matches'] = {};
  for (const e of entries) matches[itemKey(e)] = { osm: e.osm_ids, method: e.match };
  const label = (osm: string) => {
    const f = featuresByOsm.get(osm)?.[0];
    if (!f) return `${osm} (not on map)`;
    return [f.ref && `[${f.ref}]`, f.name].filter(Boolean).join(' ') || osm;
  };
  const matched = entries
    .filter((e) => e.osm_ids.length)
    .map((e) => ({ key: itemKey(e), method: e.match, map: [...new Set(e.osm_ids.map(label))] }));

  const report: MatchReport = {
    resort,
    generated_at: new Date().toISOString(),
    runs: count('run'),
    lifts: count('lift'),
    by_method,
    unmatched,
    unused_overrides: [...Object.keys(overrides.match ?? {}), ...Object.keys(overrides.ignore ?? {})].filter((k) => !usedOverrides.has(k)),
    stale_override_osm_ids: Object.entries(overrides.match ?? {}).flatMap(([key, ids]) =>
      ids.filter((osm) => !allOsm.has(osm)).map((osm) => ({ key, osm })),
    ),
    features_without_status: features
      .filter((f) => f.in_resort && isCandidate(f) && (f.name || f.ref) && !f.osm.some((o) => matchedOsm.has(o)))
      .map((f) => ({ kind: f.kind, osm: f.osm.find((o) => !o.startsWith('relation/')) ?? f.osm[0], name: f.name, ref: f.ref })),
    matches,
    matched,
  };
  if (previous) {
    report.regressions = Object.entries(previous.matches)
      .filter(([key, m]) => m.osm.length > 0 && key in matches && matches[key].osm.length === 0)
      .map(([key, m]) => ({ key, was: m.osm }));
  }
  return { entries, report };
}

/** Lookup OSM id -> entry index; an OSM id matched by several items keeps the "most open" one. */
export function indexByOsm(entries: StatusEntry[]): Record<string, number> {
  const rank = { open: 2, closed: 1, unknown: 0 } as const;
  const out: Record<string, number> = {};
  entries.forEach((e, i) => {
    for (const osm of e.osm_ids) {
      const prev = out[osm];
      if (prev === undefined || rank[e.status] > rank[entries[prev].status]) out[osm] = i;
    }
  });
  return out;
}

export function reportToMarkdown(r: MatchReport): string {
  const lines = [
    `# Match report: ${r.resort}`,
    '',
    `Generated ${r.generated_at}`,
    '',
    `- Runs: matched **${r.runs.matched}/${r.runs.total}**${r.runs.ignored ? ` (${r.runs.ignored} ignored on purpose)` : ''}`,
    `- Lifts: matched **${r.lifts.matched}/${r.lifts.total}**${r.lifts.ignored ? ` (${r.lifts.ignored} ignored on purpose)` : ''}`,
    `- By method: ${Object.entries(r.by_method).map(([k, v]) => `${k} ${v}`).join(', ')}`,
    '',
  ];
  if (r.regressions?.length) {
    lines.push('## ⚠️ Regressions (matched before, unmatched now)', '');
    for (const g of r.regressions) lines.push(`- \`${g.key}\` was ${g.was.join(', ')}`);
    lines.push('');
  }
  if (r.stale_override_osm_ids.length) {
    lines.push('## ⚠️ Overrides pointing at OSM ids no longer on the map', '');
    for (const s of r.stale_override_osm_ids) lines.push(`- \`${s.key}\` → ${s.osm}`);
    lines.push('');
  }
  if (r.unused_overrides.length) {
    lines.push('## Overrides not used by any current source item', '');
    for (const k of r.unused_overrides) lines.push(`- \`${k}\``);
    lines.push('');
  }
  lines.push('## Unmatched source items', '');
  if (!r.unmatched.length) lines.push('None.');
  for (const u of r.unmatched) {
    lines.push(
      `- ${u.kind} ${u.source_id ? `**${u.source_id}** ` : ''}"${u.source_name}": ${u.reason}` +
        (u.closest ? ` (closest: "${u.closest.name}" ${u.closest.osm}, score ${u.closest.score})` : ''),
    );
  }
  lines.push('', `## Map features without status (${r.features_without_status.length})`, '');
  for (const f of r.features_without_status.slice(0, 200)) lines.push(`- ${f.kind} ${f.ref ? `[${f.ref}] ` : ''}${f.name ?? ''} (${f.osm})`);
  lines.push('', `## Matched (${r.matched.length})`, '');
  for (const m of r.matched) lines.push(`- \`${m.key}\` (${m.method}) → ${m.map.slice(0, 6).join('; ')}${m.map.length > 6 ? ` … +${m.map.length - 6}` : ''}`);
  return lines.join('\n') + '\n';
}
