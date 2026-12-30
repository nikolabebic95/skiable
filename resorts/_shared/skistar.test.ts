import { describe, expect, it } from 'vitest';
import { areaItems, skistarAdapter } from './skistar.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test' } as ResortConfig;

/** A row as it is in an area's fragment. */
const row = (id: string, name: string, text: string, state: string) => `
  <li class="c-lpv-list__item">
    <button data-fn-modal-template-data='{ "url": "/Lpv/PistMap?lang=en&amp;area=test&amp;item=${id}" }'></button>
    <div class="c-lpv-list__item-icon-text">1</div>
    <div class="c-lpv-list__item-name"> ${name}
    </div>
    <div class="c-lpv-list__item-status c-lpv-list__item-status--is-${state}">${text}</div>
  </li>`;
const page = (lifts: string, runs: string) => `<div class="lpvliftlistblock"><ul>${lifts}</ul></div><div class="lpvslopelistblock"><ul>${runs}</ul></div>`;
const LIFT = row('l-1', 'Solliften', '<span>Open</span>\n <span>9:00 – 15:30</span>', 'open');
const RUN = row('s-1', 'Gustav', '<span>Open</span>', 'open');

describe('SkiStar adapter', () => {
  it('reads lifts with their hours, and runs', () => {
    expect(areaItems(page(LIFT, RUN), 'Area')).toEqual([
      { kind: 'lift', source_id: 'l-1', source_name: 'Solliften', status: 'open', raw_status: 'Open 9:00 – 15:30', sector: 'Area', hours: { opens: '09:00', closes: '15:30' } },
      { kind: 'run', source_id: 's-1', source_name: 'Gustav', status: 'open', raw_status: 'Open', sector: 'Area' },
    ]);
  });

  it.each([
    ['Open', 'open', 'open'],
    ['Closed', 'closed', 'closed'],
    ['Partially open', 'open', 'open'],
    ['Partially open', 'closed', 'unknown'],
    ['Open', 'closed', 'unknown'],
    ['Some new state', 'open', 'unknown'],
    ['', 'open', 'unknown'],
  ])('reads "%s" shown as %s as %s', (text, state, status) => {
    expect(areaItems(page('', row('s-1', 'Gustav', text, state)), 'Area')[0]!.status).toBe(status);
  });

  it('says when an open run is only partly open', () => {
    expect(areaItems(page('', row('s-1', 'Gustav', 'Partially open', 'open')), 'Area')[0]).toMatchObject({ status: 'open', basis: 'partly open', raw_status: 'Partially open' });
  });

  it('lists an item with a notice once', () => {
    expect(areaItems(page(LIFT, RUN + RUN), 'Area')).toHaveLength(2);
  });

  it('keeps items with one name in two areas apart', () => {
    const items = skistarAdapter({ a: 'A', b: 'B' }).parse({ a: page(LIFT, RUN), b: page(LIFT.replace('l-1', 'l-2'), RUN) }, config);
    expect(items.filter((i) => i.kind === 'lift').map((i) => [i.source_id, i.sector])).toEqual([['l-1', 'A'], ['l-2', 'B']]);
  });

  it('fails when an area is missing or has no states, rather than drop it or show it as unknown', () => {
    const { parse } = skistarAdapter({ a: 'A', b: 'B' });
    expect(() => parse({ a: page(LIFT, RUN) }, config)).toThrow(/missing "b"/);
    expect(() => parse({ a: page(LIFT, RUN), b: page(LIFT, '') }, config)).toThrow(/no runs with a state in the "b"/);
    expect(() => parse({ a: page(LIFT, RUN), b: page(row('l-1', 'Solliften', '', 'open'), RUN) }, config)).toThrow(/no lifts with a state in the "b"/);
  });
});
