// The status health at the top of the debug view: which resorts need attention, why and since when.
import type { StatusIndex } from '../../scripts/lib/types.ts';
import { ago } from './status-core.ts';
import { el } from './ui.ts';

/** The status job runs every half hour; after this long without one it has stopped. */
const JOB_STOPPED_MS = 3 * 60 * 60_000;

interface Row {
  name: string;
  why: string;
  since?: string;
  error?: string;
}

export interface Health {
  /** Need attention, longest first. */
  problems: Row[];
  /** The latest try failed, but the status is still recent. */
  retrying: Row[];
  /** Frozen data would go unnoticed. */
  undated: Row[];
  /** On the map without live status, on purpose. */
  noSource: number;
  /** Set when the status job itself has stopped. */
  stoppedSince?: string;
}

export function statusHealth(resorts: { id: string; name: string }[], index: StatusIndex, now = Date.now()): Health {
  const health: Health = { problems: [], retrying: [], undated: [], noSource: 0 };
  for (const { id, name } of resorts) {
    const s = index.resorts.find((r) => r.resort === id);
    if (!s) health.problems.push({ name, why: 'missing from the latest status run' });
    else if (s.attention) health.problems.push({ name, why: s.attention, since: s.attention_since, error: s.error });
    else if (!s.ok) health.retrying.push({ name, why: 'the latest try failed; the map shows the last good status', since: s.fetched_at, error: s.error });
    else if (s.no_source) health.noSource++;
    else if (s.undated) health.undated.push({ name, why: s.undated });
  }
  health.problems.sort((a, b) => (a.since ?? '').localeCompare(b.since ?? ''));
  if (!(now - Date.parse(index.generated_at) < JOB_STOPPED_MS)) health.stoppedSince = index.generated_at;
  return health;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

function list(rows: Row[], cls = '') {
  return el(
    'ul',
    { class: cls },
    ...rows.map((r) =>
      el(
        'li',
        {},
        el('strong', {}, r.name),
        el('div', {}, `${capital(r.why)}.`),
        r.since && el('div', {}, `Since ${when(r.since)} (${ago(r.since)})`),
        r.error && el('div', { class: 'muted small' }, `Error: ${r.error}`),
      ),
    ),
  );
}

export function renderHealth(resorts: { id: string; name: string }[], index: StatusIndex | undefined): HTMLElement {
  if (!index) return el('section', { class: 'health' }, el('p', { class: 'headline bad' }, "✕ Couldn't load the status of the resorts."));
  const { problems, retrying, undated, noSource, stoppedSince } = statusHealth(resorts, index);
  const healthy = resorts.length - problems.length - retrying.length - undated.length - noSource;
  return el(
    'section',
    { class: 'health' },
    stoppedSince && el('p', { class: 'headline bad' }, `✕ The status job has stopped: its last run was ${when(stoppedSince)} (${ago(stoppedSince)}). Everything below is from then.`),
    problems.length
      ? el('p', { class: 'headline bad' }, `✕ ${problems.length} of ${resorts.length} resorts need${problems.length === 1 ? 's' : ''} attention`)
      : !stoppedSince && el('p', { class: 'headline good' }, '✓ Everything is fine: no known problems'),
    el('p', {}, `${healthy} of ${resorts.length} resorts are healthy${undated.length ? `, and for ${undated.length} we can't tell if they're frozen` : ''}${noSource ? `. ${noSource} ${noSource === 1 ? 'is' : 'are'} on the map without live status` : ''}.`),
    problems.length > 0 && list(problems, 'problems'),
    retrying.length > 0 && el('details', { open: true }, el('summary', {}, `Failed just now (${retrying.length})`), list(retrying)),
    undated.length > 0 &&
      el(
        'details',
        {},
        el('summary', {}, `Can't tell if frozen (${undated.length})`),
        el('p', { class: 'muted small' }, 'These answer normally, but frozen data would go unnoticed.'),
        list(undated),
      ),
    !stoppedSince && el('p', { class: 'muted small' }, `Checked ${ago(index.generated_at)}`),
  );
}
