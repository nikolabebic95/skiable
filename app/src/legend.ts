import { el, openSheet } from './ui.ts';
import type { RunConvention } from '../../scripts/lib/types.ts';
import { CLOSED_COLOUR, CLOSED_OPACITY, doubleBlack, LIFT_COLOUR, RUN_COLOURS, runArrow, UNKNOWN_COLOUR } from './mapstyle.ts';
import { CONVENTION_REGIONS, difficultyRows } from './difficulty.ts';

const dashes = (colour: string, on: number, off: number) => `repeating-linear-gradient(90deg,${colour} 0 ${on}px,transparent ${on}px ${on + off}px)`;

function swatch(colour: string, opts: { closed?: boolean; dashed?: boolean; thin?: boolean } = {}): HTMLElement {
  // Closed: thin, faint dashes with no white halo, like on the map.
  if (opts.closed) {
    return el('span', { class: 'swatch' }, el('span', { style: `background:${dashes(colour, 5, 5)};opacity:${CLOSED_OPACITY};height:3px` }));
  }
  return el(
    'span',
    { class: 'swatch', style: 'background:#fff' },
    el('span', { style: `background:${opts.dashed ? dashes(colour, 6, 6) : colour};${opts.thin ? 'height:4px' : ''}` }),
  );
}

function iconSwatch(colour: string, icon: HTMLCanvasElement, width: number, height: number): HTMLElement {
  const s = swatch(colour);
  icon.style.cssText = `position:absolute;width:${width}px;height:${height}px`;
  s.style.position = 'relative';
  s.append(icon);
  return s;
}

export function showLegend(conventions: RunConvention[]): void {
  const row = (s: HTMLElement, text: string) => el('li', {}, s, el('span', {}, text));
  const difficulties = (c: RunConvention) =>
    difficultyRows(c).map((d) => row(d.doubleBlack ? iconSwatch(d.colour, doubleBlack(d.colour), 26, 16) : swatch(d.colour), d.text));
  const example = conventions.includes('europe') || conventions.includes('japan') ? RUN_COLOURS.red : RUN_COLOURS.blue;
  const dashedToo = conventions.some((c) => c !== 'north_america');
  openSheet(
    'Legend',
    ...conventions.flatMap((c) => [conventions.length > 1 ? el('h3', {}, CONVENTION_REGIONS[c]) : null, el('ul', { class: 'legend' }, ...difficulties(c))]),
    conventions.length > 1 ? el('h3', {}, 'Everywhere') : null,
    el(
      'ul',
      { class: 'legend' },
      row(swatch(RUN_COLOURS.orange, { dashed: true }), 'Freeride'),
      dashedToo ? row(swatch(example, { dashed: true }), `Dashed: ungroomed${conventions.length > 1 ? ' (solid in North America)' : ''}`) : null,
      row(swatch(RUN_COLOURS.grey), 'Dark grey: no difficulty given'),
      row(iconSwatch(example, runArrow(example), 12, 14), 'Arrows point downhill'),
      row(swatch(LIFT_COLOUR), 'Lift (open)'),
      row(swatch(example, { closed: true }), 'Closed run: faint thin dashes in its colour'),
      row(swatch(CLOSED_COLOUR, { closed: true }), 'Closed lift: faint thin grey dashes'),
      row(swatch(UNKNOWN_COLOUR, { thin: true }), 'Light grey: status unknown — not confirmed open'),
    ),
  );
}
