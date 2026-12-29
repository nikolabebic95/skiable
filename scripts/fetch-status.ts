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
// or when its min_interval_minutes hasn't passed yet (so it is republished without fetching). It's also where the
// status from before closing time comes from, which a resort keeps until the morning (scripts/lib/evening.ts). While
// the lifts are closing, that status waits in app/public/status/<id>.day.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { cliResorts, loadResort, PUBLIC_DIR, resortIds, RUNS_DIR } from './lib/resorts.ts';
import { extensionFor, fetchSource, politeFetch, requestBudget, type FetchResult, type RequestBudget } from './lib/http.ts';
import { indexByOsm, itemKey, matchItems, reportToMarkdown, type MapFeature, type MatchReport } from './lib/match.ts';
import type { HoursPeriod, RawResponses, ResortConfig, ResortStatus, SourceItem, StatusAdapter, StatusEntry, StatusSummary } from './lib/types.ts';
import { isMain } from './lib/cli.ts';
import { daytimeStatus, maybeEvening } from './lib/evening.ts';
import { loadFixtures } from './lib/fixtures.ts';
import { loadSchedule, localDate, scheduledItems, withSchedule } from './lib/schedule.ts';
import { applyItemHours, derivedHours, hoursOn, sourceTime } from './lib/hours.ts';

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

/** A file from the deployed site (SKIABLE_PREVIOUS_URL), or null when there is none or it can't be read. */
async function fromDeployedSite<T>(path: string, budget: RequestBudget): Promise<T | null> {
  const base = process.env.SKIABLE_PREVIOUS_URL;
  if (!base) return null;
  try {
    const res = await politeFetch({ url: `${base.replace(/\/$/, '')}/${path}` }, undefined, budget);
    return res.status < 400 ? (JSON.parse(res.body) as T) : null;
  } catch {
    return null;
  }
}

async function previousReport(id: string, budget: RequestBudget): Promise<MatchReport | null> {
  const deployed = await fromDeployedSite<MatchReport>(`data/${id}/match-report.json`, budget);
  if (deployed) return deployed;
  const local = join(PUBLIC_DIR, 'data', id, 'match-report.json');
  return existsSync(local) ? (JSON.parse(readFileSync(local, 'utf8')) as MatchReport) : null;
}

/** The published status of a resort, or the one saved for the evening (`<id>.day`). */
async function previousStatus(name: string, budget: RequestBudget): Promise<ResortStatus | null> {
  const deployed = await fromDeployedSite<ResortStatus>(`status/${name}.json`, budget);
  if (deployed) return deployed;
  const local = join(PUBLIC_DIR, 'status', `${name}.json`);
  return existsSync(local) ? (JSON.parse(readFileSync(local, 'utf8')) as ResortStatus) : null;
}

/** A failed fetch republishes the last good status (its own fetched_at kept) with the failure attached. */
export function carryForward(prev: ResortStatus | null, error: string, failedAt: string): ResortStatus | null {
  return prev?.ok ? { ...prev, error, failed_at: failedAt } : null;
}

/** The items that failed optional sources supplied last time, without those that `current` has, ready to be matched again. */
export function lastItemsOf(sourceKeys: Iterable<string>, prev: ResortStatus | null, current: SourceItem[]): SourceItem[] {
  if (!prev?.ok) return [];
  const keys = new Set(sourceKeys);
  const listed = new Set(current.map(itemKey));
  return prev.items.filter((i) => i.source_key && keys.has(i.source_key) && !listed.has(itemKey(i))).map(({ osm_ids: _ids, match: _match, ...item }) => item);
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
  log: Pick<Console, 'warn'> = console,
): Pick<ResortStatus, 'hours' | 'hours_basis'> {
  const today = localDate(now, config.timezone);
  let live: HoursPeriod[] = [];
  try {
    live = adapter.hours?.(raw, config, today) ?? [];
  } catch (e) {
    log.warn(`${config.id}: could not read hours: ${(e as Error).message}`);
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

const HOUR_MS = 3_600_000;
const OLD_STATUS_MS = 3 * HOUR_MS;
/** Some sources only change their time when a run or lift does, which can take over a day (Kronplatz: 27 h). */
const FROZEN_SOURCE_MS = 48 * HOUR_MS;

/** Why someone should look at this resort and since when, if they should: its status is old, or its source seems frozen. */
export function attention(status: ResortStatus, now: number): Pick<StatusSummary, 'attention' | 'attention_since'> {
  if (!status.ok) return { attention: 'no status to show: the website keeps failing', attention_since: status.failing_since ?? status.fetched_at };
  // A status kept for the night is old on purpose, so its age counts from the morning, unless the website was failing before.
  const { kept, failed_at } = status;
  const until = kept && (!failed_at || failed_at >= kept.until) ? kept.until : undefined;
  if (until && now < Date.parse(until)) now = Date.parse(status.fetched_at);
  const since = until ?? status.fetched_at;
  if (now - Date.parse(since) > OLD_STATUS_MS) {
    const why = status.failed_at ? 'the website keeps failing, so the map shows an old status' : 'the website answers, but with old data';
    return { attention: why, attention_since: since };
  }
  if (now - Date.parse(status.source_updated_at ?? '') > FROZEN_SOURCE_MS) {
    return { attention: "the website answers, but hasn't updated its data; it may be frozen", attention_since: status.source_updated_at };
  }
  return {};
}

/** Why a frozen source would go unnoticed, if it would. */
export function undated(adapter: StatusAdapter, status: ResortStatus): string | undefined {
  if (status.no_source) return undefined;
  if (status.source_updated_at) return adapter.undatedPart && `no update time for ${adapter.undatedPart}`;
  return adapter.sourceChangedAt ? "couldn't read the website's update time" : "the website doesn't say when it was updated";
}

function readSourceTime(
  config: ResortConfig,
  adapter: StatusAdapter,
  raw: RawResponses,
  lastModified: Record<string, string>,
  log: Pick<Console, 'warn'>,
): string | undefined {
  try {
    const time = adapter.sourceChangedAt?.(raw, config, lastModified);
    if (!time) return undefined;
    const ms = sourceTime(time, config.timezone);
    if (Number.isNaN(ms)) throw new Error(`"${time}" is not a time`);
    return new Date(ms).toISOString();
  } catch (e) {
    log.warn(`${config.id}: could not read the source's update time: ${(e as Error).message}`);
    return undefined;
  }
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

type ResortLog = ReturnType<typeof resortLog>;

/** Collects one resort's log lines and prints them together, so resorts running at the same time don't mix theirs. */
function resortLog() {
  const lines: ['log' | 'warn' | 'error', string][] = [];
  return {
    log: (s: string) => void lines.push(['log', s]),
    warn: (s: string) => void lines.push(['warn', s]),
    error: (s: string) => void lines.push(['error', s]),
    flush: () => lines.forEach(([level, s]) => console[level](s)),
  };
}

export async function fetchStatus(
  ids: string[],
  opts: { matchReport?: boolean; fixtures?: boolean; requestsAtOnce?: number; maxFetchMs?: number; retryPausesMs?: number[] } = {},
) {
  // Past maxFetchMs, resorts that are still queued keep their last good status, so that a website with many resorts
  // that has stopped answering can't push the job past its time limit and block everyone's update.
  const budget = requestBudget(opts.requestsAtOnce ?? 8, opts.maxFetchMs ?? 8 * 60_000, opts.retryPausesMs);
  // Not limited by maxFetchMs: this is how a resort that wasn't fetched keeps its status.
  const deployedSite = requestBudget(8, Infinity, opts.retryPausesMs);
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const runDir = join(RUNS_DIR, runId);
  const statusDir = join(PUBLIC_DIR, 'status');
  mkdirSync(statusDir, { recursive: true });
  // One request per distinct source per run, even if several resorts share it.
  const fetched = new Map<string, Promise<FetchResult>>();

  async function processResort(id: string, log: ResortLog): Promise<StatusSummary> {
    const dir = join(runDir, id);
    mkdirSync(dir, { recursive: true });
    let fetchedAt = new Date().toISOString();
    let status: ResortStatus;
    let ok = true;
    let cannotTell: string | undefined;
    let kept: ResortStatus | undefined;
    const republish = (prev: ResortStatus, adapter: StatusAdapter): StatusSummary => {
      writeFileSync(join(statusDir, `${id}.json`), JSON.stringify(prev));
      return { resort: id, ok: !prev.failed_at, fetched_at: prev.fetched_at, error: prev.error, ...attention(prev, Date.now()), undated: undated(adapter, prev), counts: prev.counts };
    };
    try {
      const { config, adapter, overrides } = await loadResort(id);
      const start = new Date(fetchedAt);
      if (!opts.fixtures && config.status_sources.length && config.evening !== 'live' && maybeEvening(start, config.timezone)) {
        const [prev, saved] = await Promise.all([id, `${id}.day`].map((name) => previousStatus(name, deployedSite).catch(() => null)));
        const day = daytimeStatus(prev, saved, start, config.timezone);
        if (day.save) writeFileSync(join(statusDir, `${id}.day.json`), JSON.stringify(day.save));
        kept = day.publish;
        if (kept) log.log(`${id}: closed for the day; keeping its status from ${kept.fetched_at} until ${kept.kept!.until}`);
        // The weekly matching still needs the website's items; the kept status is published after it.
        if (kept && !opts.matchReport) return republish(kept, adapter);
      }
      if (!opts.fixtures && !opts.matchReport && config.min_interval_minutes) {
        const prev = await previousStatus(id, deployedSite);
        if (withinInterval(prev, config.min_interval_minutes, Date.parse(fetchedAt))) {
          log.log(`${id}: last fetched ${prev!.fetched_at}, under ${config.min_interval_minutes} min ago; republishing it`);
          return republish(prev!, adapter);
        }
      }
      const raw: Record<string, string> = opts.fixtures && config.status_sources.length ? loadFixtures(id) : {};
      const requestTimes: string[] = [];
      const lastModified: Record<string, string> = {};
      const failed = new Map<string, string>();
      for (const src of opts.fixtures ? [] : config.status_sources) {
        const key = `${src.method ?? 'GET'} ${src.url} ${src.body ?? ''}`;
        if (!fetched.has(key)) fetched.set(key, fetchSource(src, undefined, budget));
        try {
          const res = await fetched.get(key)!;
          writeFileSync(join(dir, `${src.key}.${extensionFor(res.contentType, res.body)}`), res.body);
          if (res.status >= 400) throw new Error(`${src.name}: HTTP ${res.status}`);
          raw[src.key] = res.body;
          if (res.lastModified) lastModified[src.key] = res.lastModified;
          requestTimes.push(res.fetchedAt);
        } catch (e) {
          if (!src.optional) throw e;
          failed.set(src.key, (e as Error).message);
        }
      }
      // Resorts queue for their website, so the status is as old as its first request, not as the start of the run.
      fetchedAt = requestTimes.sort()[0] ?? fetchedAt;
      // And no newer than the source itself says it is.
      const updatedAt = adapter.updatedAt?.(raw, config).toISOString();
      if (updatedAt && updatedAt < fetchedAt) fetchedAt = updatedAt;
      const parsed = adapter.parse(raw, config, (key, why) => failed.set(key, why), localDate(new Date(fetchedAt), config.timezone));
      const prevStatus = failed.size && !opts.fixtures ? await previousStatus(id, deployedSite).catch(() => null) : null;
      const lastItems = lastItemsOf(failed.keys(), prevStatus, parsed);
      for (const [key, why] of failed) {
        const now = lastItems.some((i) => i.source_key === key) ? `keeping its last good status from ${prevStatus!.fetched_at}` : 'continuing without it';
        log.warn(`${id}: optional source "${key}" failed, ${now}: ${why}`);
      }
      // The status is as old as its oldest part.
      if (lastItems.length && prevStatus!.fetched_at < fetchedAt) fetchedAt = prevStatus!.fetched_at;
      const failure = lastItems.length ? { error: [...failed.values()].join('; '), failed_at: new Date().toISOString() } : undefined;
      ok = !failure;
      const schedule = loadSchedule(id);
      const noSource = !config.status_sources.length && !schedule;
      const current = [...parsed, ...lastItems];
      const items = schedule ? withSchedule(current, scheduledItems(schedule, new Date(fetchedAt))) : current;
      writeFileSync(join(dir, 'normalized.json'), JSON.stringify(items, null, 1));
      const hours = resortHours(config, adapter, raw, items, new Date(fetchedAt), log);

      const sourceUpdatedAt = opts.fixtures ? undefined : (updatedAt ?? readSourceTime(config, adapter, raw, lastModified, log));

      const prev = await previousReport(id, deployedSite);
      const { entries, report } = matchItems(id, items, loadMapFeatures(id), overrides, prev);
      // The hours page has no runs or lifts, so without it nothing is missing from the matching.
      const failedSources = [...failed].filter(([key]) => key !== 'hours').map(([key, why]) => `${config.status_sources.find((s) => s.key === key)?.name ?? key}: ${why}`);
      if (failedSources.length) report.failed_sources = failedSources;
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
        ...failure,
        ...(noSource ? { no_source: true as const } : {}),
        ...(sourceUpdatedAt ? { source_updated_at: sourceUpdatedAt } : {}),
        ...(config.min_interval_minutes ? { refresh_minutes: config.min_interval_minutes } : {}),
        timezone: config.timezone,
        ...hours,
        source: [
          ...config.status_sources.map((s) => ({ name: s.name, url: s.page_url ?? s.url })),
          ...(schedule ? [schedule.source] : []),
          ...(hours.hours_basis === 'config' ? [config.hours!.source] : []),
        ],
        counts: countEntries(entries),
        items: entries,
        by_osm: indexByOsm(entries),
      };
      if (!opts.fixtures) cannotTell = undated(adapter, status);
      const c = status.counts;
      log.log(
        `${id}: runs ${c.runs.open} open/${c.runs.total} (matched ${c.runs.matched}), lifts ${c.lifts.open} open/${c.lifts.total} (matched ${c.lifts.matched})` +
          (report.regressions?.length ? `  ⚠️ ${report.regressions.length} regressions` : '') +
          (report.stale_override_osm_ids.length ? `  ⚠️ ${report.stale_override_osm_ids.length} stale override ids` : ''),
      );
    } catch (e) {
      const msg = (e as Error).message;
      log.error(`${id}: FAILED: ${msg}`);
      writeFileSync(join(dir, 'error.txt'), inspect(e));
      ok = false;
      const prev = opts.fixtures ? null : await previousStatus(id, deployedSite).catch(() => null);
      const last = carryForward(prev, msg, fetchedAt);
      if (last) log.error(`${id}: keeping last good status from ${last.fetched_at}`);
      const failingSince = prev?.failing_since ?? prev?.fetched_at ?? fetchedAt;
      status = last ?? { resort: id, ok: false, fetched_at: fetchedAt, failing_since: failingSince, source: [], error: msg, counts: emptyCounts(), items: [], by_osm: {} };
    }
    if (kept) {
      status = kept;
      fetchedAt = kept.fetched_at;
      ok = !kept.failed_at;
    }
    writeFileSync(join(statusDir, `${id}.json`), JSON.stringify(status));
    // The summary reports this run's outcome, even when an older good status is republished.
    return { resort: id, ok, fetched_at: fetchedAt, error: status.error, ...attention(status, Date.now()), undated: cannotTell, no_source: status.no_source, counts: status.counts };
  }
  // Every resort starts right away and waits its turn per website; the budget limits the requests, not the resorts.
  const summary = await Promise.all(
    ids.map(async (id) => {
      const log = resortLog();
      try {
        return await processResort(id, log);
      } finally {
        log.flush();
      }
    }),
  );
  writeFileSync(join(statusDir, 'index.json'), JSON.stringify({ generated_at: new Date().toISOString(), resorts: summary }, null, 1));
  writeFileSync(join(runDir, 'summary.json'), JSON.stringify(summary, null, 1));
  const flagged = summary.filter((s) => s.attention);
  if (flagged.length) console.warn(`Needs attention:\n${flagged.map((s) => `  ${s.resort}: ${s.attention} (since ${s.attention_since})`).join('\n')}`);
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
