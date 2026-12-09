// Debug view: per-resort matched/unmatched counts and the unmatched source items, straight from
// the published status/index.json and data/<id>/match-report.json.
import type { ResortIndexEntry } from '../../scripts/lib/types.ts';
import { el, openSheet } from './ui.ts';
import { ago } from './status-core.ts';

interface IndexEntry {
  resort: string;
  ok: boolean;
  fetched_at: string;
  error?: string;
  counts?: { runs: { total: number; matched: number; open: number; closed: number }; lifts: { total: number; matched: number; open: number; closed: number } };
}

interface Report {
  generated_at: string;
  runs: { total: number; matched: number; ignored: number };
  lifts: { total: number; matched: number; ignored: number };
  unmatched: { kind: string; source_name: string; source_id?: string; reason: string; closest?: { name: string; osm: string; score: number } }[];
  regressions?: { key: string; was: string[] }[];
  stale_override_osm_ids?: { key: string; osm: string }[];
}

async function get<T>(url: string): Promise<T | undefined> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    return res.ok ? ((await res.json()) as T) : undefined;
  } catch {
    return undefined;
  }
}

export async function showDebug(resorts: ResortIndexEntry[], root: string): Promise<void> {
  openSheet('Debug', el('p', { class: 'muted' }, 'Loading…'));
  const index = await get<{ resorts: IndexEntry[] }>(`${root}status/index.json`);
  const reports = await Promise.all(resorts.map((r) => get<Report>(`${root}data/${r.id}/match-report.json`)));
  const sections = resorts.map((r, i) => {
    const s = index?.resorts.find((x) => x.resort === r.id);
    const rep = reports[i];
    const c = s?.counts;
    return el(
      'section',
      { class: 'debug-resort' },
      el('h3', {}, r.name),
      el(
        'p',
        {},
        s ? (s.ok ? `Status OK, fetched ${ago(s.fetched_at)}` : `Status FAILED ${ago(s.fetched_at)}: ${s.error ?? ''}`) : 'No status file',
      ),
      c &&
        el(
          'table',
          { class: 'counts' },
          el('tr', {}, el('th', {}, ''), el('th', {}, 'matched'), el('th', {}, 'open'), el('th', {}, 'closed')),
          el('tr', {}, el('td', {}, 'Runs'), el('td', {}, `${c.runs.matched}/${c.runs.total}`), el('td', {}, String(c.runs.open)), el('td', {}, String(c.runs.closed))),
          el('tr', {}, el('td', {}, 'Lifts'), el('td', {}, `${c.lifts.matched}/${c.lifts.total}`), el('td', {}, String(c.lifts.open)), el('td', {}, String(c.lifts.closed))),
        ),
      rep
        ? el(
            'div',
            {},
            el('p', { class: 'muted small' }, `Match report ${ago(rep.generated_at)} · map extract ${r.extracted_at ? ago(r.extracted_at) : 'unknown'}`),
            rep.regressions?.length ? el('p', { class: 'warn-text' }, `⚠ ${rep.regressions.length} item(s) matched last week but not now: ${rep.regressions.map((x) => x.key).join(', ')}`) : null,
            rep.stale_override_osm_ids?.length ? el('p', { class: 'warn-text' }, `⚠ Overrides point at OSM ids no longer on the map: ${rep.stale_override_osm_ids.map((x) => `${x.key} → ${x.osm}`).join(', ')}`) : null,
            rep.unmatched.length
              ? el(
                  'ul',
                  { class: 'unmatched' },
                  ...rep.unmatched.map((u) =>
                    el('li', {}, el('strong', {}, `${u.kind}: ${u.source_name}`), el('br', {}), el('span', { class: 'muted small' }, u.reason + (u.closest ? ` (closest: ${u.closest.name}, ${u.closest.score.toFixed(2)})` : ''))),
                  ),
                )
              : el('p', {}, 'Everything matched.'),
          )
        : el('p', { class: 'muted' }, 'No match report published.'),
    );
  });
  openSheet('Debug', ...sections);
}
