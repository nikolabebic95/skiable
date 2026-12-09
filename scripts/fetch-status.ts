// Fetches live status for every resort, joins it to the map extracts and writes:
//   app/public/status/<id>.json        published status (per item, joined to OSM ids)
//   app/public/status/index.json       summary of all resorts
//   .runs/<run-id>/<id>/...            raw responses, normalized items, match report (debug artifact)
// With --match-report it also writes the weekly matching artefacts into app/public/data/<id>/:
//   matching.auto.json, match-report.json, match-report.md
// Usage: npm run status [-- resort-id ...] [--match-report] [--fixtures]
//   --fixtures parses resorts/<id>/fixtures/* instead of fetching (offline matching work).
// Env SKIABLE_PREVIOUS_URL=https://<site> compares match reports against the deployed site, and is where a
// resort's last good status is taken from when its website fails (so the map keeps showing it, marked as failed)
// or when its min_interval_minutes hasn't passed yet (so it is republished without fetching).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cliResorts, loadResort, PUBLIC_DIR, resortIds, RUNS_DIR } from './lib/resorts.ts';
import { extensionFor, fetchSource, type FetchResult } from './lib/http.ts';
import { indexByOsm, matchItems, reportToMarkdown, type MapFeature, type MatchReport } from './lib/match.ts';
import type { HoursPeriod, RawResponses, ResortConfig, ResortStatus, SourceItem, StatusAdapter, StatusEntry } from './lib/types.ts';
import { isMain } from './lib/cli.ts';
import { loadFixtures } from './lib/fixtures.ts';
import { loadSchedule, localDate, scheduledItems, withSchedule } from './lib/schedule.ts';
import { applyItemHours, derivedHours, hoursOn } from './lib/hours.ts';

export function loadMapFeatures(id: string): MapFeature[] {
  const out: MapFeature[] = [];
  for (const kind of ['run', 'lift'] as const) {
    const file = join(PUBLIC_DIR, 'data', id, `${kind}s.geojson`);
    if (!existsSync(file)) throw new Error(`Missing ${file}; run "npm run extract" first`);
    const fc = JSON.parse(readFileSync(file, 'utf8')) as { features: { properties: Record<string, any> }[] };
    for (const f of fc.features) {
      const p = f.properties;
      out.push({ kind, osm: p.osm, name: p.name, ref: p.ref, in_resort: p.in_resort, uses: p.uses });
    }
  }
  return out;
}

async function previousReport(id: string): Promise<MatchReport | null> {
  const base = process.env.SKIABLE_PREVIOUS_URL;
  if (base) {
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/data/${id}/match-report.json`);
      if (res.ok) return (await res.json()) as MatchReport;
    } catch {
      // fall through to the local copy
    }
  }
  const local = join(PUBLIC_DIR, 'data', id, 'match-report.json');
  return existsSync(local) ? (JSON.parse(readFileSync(local, 'utf8')) as MatchReport) : null;
}

async function previousStatus(id: string): Promise<ResortStatus | null> {
  const base = process.env.SKIABLE_PREVIOUS_URL;
  if (base) {
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/status/${id}.json`);
      if (res.ok) return (await res.json()) as ResortStatus;
    } catch {
      // fall through to the local copy
    }
  }
  const local = join(PUBLIC_DIR, 'status', `${id}.json`);
  return existsSync(local) ? (JSON.parse(readFileSync(local, 'utf8')) as ResortStatus) : null;
}

/** A failed fetch republishes the last good status (its own fetched_at kept) with the failure attached. */
export function carryForward(prev: ResortStatus | null, error: string, failedAt: string): ResortStatus | null {
  return prev?.ok ? { ...prev, error, failed_at: failedAt } : null;
}

/** Whether a resort with min_interval_minutes can skip fetching this run because its last good status is recent enough.
 *  Five minutes of slack so a fetch that took a moment longer last time doesn't push the next one a whole run later. */
export function withinInterval(prev: ResortStatus | null, minutes: number | undefined, now: number): boolean {
  if (!minutes || !prev?.ok || prev.failed_at) return false;
  return now - Date.parse(prev.fetched_at) < (minutes - 5) * 60_000;
}

/**
 * Today's resort-wide hours (in the resort's timezone): what the status source publishes, else resort.yaml's
 * hand-maintained hours, else the earliest opening and latest closing of the items' own hours. Hours are
 * supplementary, so a parser that can't read them only warns.
 */
export function resortHours(
  config: ResortConfig,
  adapter: StatusAdapter,
  raw: RawResponses,
  items: SourceItem[],
  now: Date,
): Pick<ResortStatus, 'hours' | 'hours_basis'> {
  const today = localDate(now, config.timezone);
  let live: HoursPeriod[] = [];
  try {
    live = adapter.hours?.(raw, config) ?? [];
  } catch (e) {
    console.warn(`${config.id}: could not read hours: ${(e as Error).message}`);
  }
  // Item-specific periods fill in items that have no hours of their own (so they must run before derivedHours).
  applyItemHours(items, live, today);
  if (config.hours) applyItemHours(items, config.hours.periods, today);
  const fromSource = hoursOn(live, today);
  if (fromSource.length) return { hours: fromSource, hours_basis: 'source' };
  const fromConfig = config.hours ? hoursOn(config.hours.periods, today) : [];
  if (fromConfig.length) return { hours: fromConfig, hours_basis: 'config' };
  const derived = derivedHours(items);
  return derived ? { hours: [derived], hours_basis: 'derived' } : {};
}

function emptyCounts(): ResortStatus['counts'] {
  return { runs: { total: 0, matched: 0, open: 0, closed: 0 }, lifts: { total: 0, matched: 0, open: 0, closed: 0 } };
}

function countEntries(entries: StatusEntry[]): ResortStatus['counts'] {
  const c = emptyCounts();
  for (const e of entries) {
    const k = e.kind === 'run' ? c.runs : c.lifts;
    k.total++;
    if (e.osm_ids.length) k.matched++;
    if (e.status === 'open') k.open++;
    if (e.status === 'closed') k.closed++;
  }
  return c;
}

export async function fetchStatus(ids: string[], opts: { matchReport?: boolean; fixtures?: boolean } = {}) {
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const runDir = join(RUNS_DIR, runId);
  const statusDir = join(PUBLIC_DIR, 'status');
  mkdirSync(statusDir, { recursive: true });
  // One request per distinct source per run, even if several resorts share it.
  const fetched = new Map<string, Promise<FetchResult>>();
  const summary: { resort: string; ok: boolean; fetched_at: string; error?: string; counts: ResortStatus['counts'] }[] = [];

  for (const id of ids) {
    const dir = join(runDir, id);
    mkdirSync(dir, { recursive: true });
    const fetchedAt = new Date().toISOString();
    let status: ResortStatus;
    let ok = true;
    try {
      const { config, adapter, overrides } = await loadResort(id);
      if (!opts.fixtures && !opts.matchReport && config.min_interval_minutes) {
        const prev = await previousStatus(id);
        if (withinInterval(prev, config.min_interval_minutes, Date.parse(fetchedAt))) {
          console.log(`${id}: last fetched ${prev!.fetched_at}, under ${config.min_interval_minutes} min ago; republishing it`);
          writeFileSync(join(statusDir, `${id}.json`), JSON.stringify(prev));
          summary.push({ resort: id, ok: true, fetched_at: prev!.fetched_at, counts: prev!.counts });
          continue;
        }
      }
      const raw: Record<string, string> = opts.fixtures && config.status_sources.length ? loadFixtures(id) : {};
      for (const src of opts.fixtures ? [] : config.status_sources) {
        const key = `${src.method ?? 'GET'} ${src.url} ${src.body ?? ''}`;
        if (!fetched.has(key)) fetched.set(key, fetchSource(src));
        try {
          const res = await fetched.get(key)!;
          writeFileSync(join(dir, `${src.key}.${extensionFor(res.contentType, res.body)}`), res.body);
          if (res.status >= 400) throw new Error(`${src.name}: HTTP ${res.status}`);
          raw[src.key] = res.body;
        } catch (e) {
          if (!src.optional) throw e;
          console.warn(`${id}: optional source ${src.name} failed, continuing without it: ${(e as Error).message}`);
        }
      }
      const schedule = loadSchedule(id);
      if (!config.status_sources.length && !schedule) throw new Error('no status_sources configured and no schedule.yaml');
      const items = schedule ? withSchedule(adapter.parse(raw, config), scheduledItems(schedule, new Date(fetchedAt))) : adapter.parse(raw, config);
      writeFileSync(join(dir, 'normalized.json'), JSON.stringify(items, null, 1));
      const hours = resortHours(config, adapter, raw, items, new Date(fetchedAt));

      const prev = await previousReport(id);
      const { entries, report } = matchItems(id, items, loadMapFeatures(id), overrides, prev);
      writeFileSync(join(dir, 'match-report.json'), JSON.stringify(report, null, 1));
      writeFileSync(join(dir, 'match-report.md'), reportToMarkdown(report));
      if (opts.matchReport) {
        const dataDir = join(PUBLIC_DIR, 'data', id);
        writeFileSync(join(dataDir, 'match-report.json'), JSON.stringify(report, null, 1));
        writeFileSync(join(dataDir, 'match-report.md'), reportToMarkdown(report));
        writeFileSync(join(dataDir, 'matching.auto.json'), JSON.stringify(report.matches, null, 1));
      }
      status = {
        resort: id,
        ok: true,
        fetched_at: fetchedAt,
        ...(config.min_interval_minutes ? { refresh_minutes: config.min_interval_minutes } : {}),
        timezone: config.timezone,
        ...hours,
        source: [
          ...config.status_sources.map((s) => ({ name: s.name, url: s.url })),
          ...(schedule ? [schedule.source] : []),
          ...(hours.hours_basis === 'config' ? [config.hours!.source] : []),
        ],
        counts: countEntries(entries),
        items: entries,
        by_osm: indexByOsm(entries),
      };
      const c = status.counts;
      console.log(
        `${id}: runs ${c.runs.open} open/${c.runs.total} (matched ${c.runs.matched}), lifts ${c.lifts.open} open/${c.lifts.total} (matched ${c.lifts.matched})` +
          (report.regressions?.length ? `  ⚠️ ${report.regressions.length} regressions` : '') +
          (report.stale_override_osm_ids.length ? `  ⚠️ ${report.stale_override_osm_ids.length} stale override ids` : ''),
      );
    } catch (e) {
      const msg = (e as Error).message;
      console.error(`${id}: FAILED: ${msg}`);
      writeFileSync(join(dir, 'error.txt'), (e as Error).stack ?? msg);
      ok = false;
      const kept = opts.fixtures ? null : carryForward(await previousStatus(id), msg, fetchedAt);
      if (kept) console.error(`${id}: keeping last good status from ${kept.fetched_at}`);
      status = kept ?? { resort: id, ok: false, fetched_at: fetchedAt, source: [], error: msg, counts: emptyCounts(), items: [], by_osm: {} };
    }
    writeFileSync(join(statusDir, `${id}.json`), JSON.stringify(status));
    // The summary reports this run's outcome, even when an older good status is republished.
    summary.push({ resort: id, ok, fetched_at: fetchedAt, error: status.error, counts: status.counts });
  }
  writeFileSync(join(statusDir, 'index.json'), JSON.stringify({ generated_at: new Date().toISOString(), resorts: summary }, null, 1));
  writeFileSync(join(runDir, 'summary.json'), JSON.stringify(summary, null, 1));
  console.log(`Debug artifacts: ${runDir}`);
  return summary;
}

if (isMain(import.meta.url)) {
  const summary = await fetchStatus(resortIds(cliResorts()), {
    matchReport: process.argv.includes('--match-report'),
    fixtures: process.argv.includes('--fixtures'),
  });
  // Partial failure is reported but does not fail the job (other resorts still publish);
  // only fail when every resort failed.
  if (summary.every((s) => !s.ok)) process.exit(1);
}
