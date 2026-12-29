// How a resort's metrics look: the table in the resort view, and the summary on the button that opens it.
import { sum, type MetricRow, type Metrics, type Split } from './metrics.ts';
import type { ItemStatus } from './status-core.ts';
import { el } from './ui.ts';

const STATUSES: ItemStatus[] = ['open', 'closed', 'unknown'];
const HEADINGS: Record<ItemStatus, string> = { open: 'Open', closed: 'Closed', unknown: 'Unknown' };

export function kmText(km: number): string {
  if (km < 0.1) return km > 0 ? '<0.1 km' : '0 km';
  return `${km < 9.95 ? km.toFixed(1) : Math.round(km)} km`;
}

const countText = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Whether anything is known to be open or closed. */
export const anyKnown = ({ runs, lifts }: Metrics): boolean => [runs.total.km, runs.total.count, lifts.total.count].some((s) => s.open + s.closed > 0);

/** Two short lines for the button: what's open or, when nothing is known, what there is. */
export function summaryLines(m: Metrics): [string, string] {
  if (!anyKnown(m)) return [`${kmText(sum(m.runs.total.km))} of runs`, countText(sum(m.lifts.total.count), 'lift')];
  return [`${kmText(m.runs.total.km.open)} open`, `${countText(m.lifts.total.count.open, 'lift')} open`];
}

function bar(split: Split): HTMLElement {
  return el('div', { class: 'split-bar', 'aria-hidden': 'true' }, ...STATUSES.map((s) => split[s] > 0 && el('span', { class: s, style: `flex-grow:${split[s]}` })));
}

export function metricsTable(m: Metrics): HTMLElement {
  const shown = anyKnown(m) ? STATUSES : (['unknown'] as const);
  const line = (r: MetricRow, runs: boolean, total: boolean) =>
    el(
      'tr',
      { class: total ? 'total' : undefined },
      el('th', { scope: 'row', class: r.colour && 'coloured' }, r.colour && el('i', { style: `background:${r.colour}` }), r.name),
      ...shown.map((s) => {
        const count = r.count[s];
        const main = runs ? r.km[s] > 0 && kmText(r.km[s]) : count > 0 && String(count);
        return el('td', {}, el('strong', {}, main || '–'), runs && count > 0 && el('span', { class: 'muted small' }, countText(count, 'run')));
      }),
    );
  const section = ({ total, rows }: Metrics['runs'], runs: boolean) =>
    rows.length
      ? el(
          'tbody',
          {},
          // Repeated per section: the first ones have scrolled away by the time you're at the lifts.
          el('tr', { class: 'headings' }, el('td', {}), ...shown.map((s) => el('th', { scope: 'col' }, el('span', { class: `status-chip ${s}` }, HEADINGS[s])))),
          line(total, runs, true),
          shown.length > 1 && el('tr', {}, el('td', { class: 'bar-cell', colspan: String(shown.length + 1) }, bar(runs ? total.km : total.count))),
          ...rows.map((r) => line(r, runs, false)),
        )
      : null;
  return el(
    'table',
    { class: 'metrics' },
    section(m.runs, true),
    section(m.lifts, false),
  );
}
