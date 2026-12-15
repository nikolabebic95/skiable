import { el, openSheet } from './ui.ts';
import { CLOSED_COLOUR, CLOSED_OPACITY, LIFT_COLOUR, RUN_COLOURS, runArrow, UNKNOWN_COLOUR } from './mapstyle.ts';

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

function arrowSwatch(colour: string): HTMLElement {
  const s = swatch(colour);
  const arrow = runArrow(colour);
  arrow.style.cssText = 'position:absolute;width:12px;height:14px';
  s.style.position = 'relative';
  s.append(arrow);
  return s;
}

export function showLegend(): void {
  const row = (s: HTMLElement, text: string) => el('li', {}, s, el('span', {}, text));
  openSheet(
    'Legend',
    el(
      'ul',
      { class: 'legend' },
      row(swatch(RUN_COLOURS.blue), 'Easy (blue)'),
      row(swatch(RUN_COLOURS.red), 'Intermediate (red)'),
      row(swatch(RUN_COLOURS.black), 'Advanced / expert (black)'),
      row(swatch(RUN_COLOURS.green), 'Novice (green)'),
      row(swatch(RUN_COLOURS.orange, { dashed: true }), 'Freeride / ungroomed'),
      row(arrowSwatch(RUN_COLOURS.red), 'Arrows point downhill'),
      row(swatch(LIFT_COLOUR), 'Lift (open)'),
      row(swatch(RUN_COLOURS.red, { closed: true }), 'Closed run: faint thin dashes in its colour'),
      row(swatch(CLOSED_COLOUR, { closed: true }), 'Closed lift: faint thin grey dashes'),
      row(swatch(UNKNOWN_COLOUR, { thin: true }), 'Light grey: status unknown — not confirmed open'),
    ),
  );
}
