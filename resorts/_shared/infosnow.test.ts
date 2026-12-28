import { describe, expect, it } from 'vitest';
import { infosnowAdapter, listItems, sourceItems, type InfosnowItem, type InfosnowOptions } from './infosnow.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test' } as ResortConfig;

/** An item as it is in a map page's tooltip script. */
function tip({ id, name, number, symbol, state }: InfosnowItem) {
  return (
    `if(e && ((e.target.parentNode.id=="${id}")||e.target.id=="${id}") ){tipId="1";showTip="${name}";` +
    (number ? `showTip+=" &nbsp;&bull;&nbsp;&nbsp;${number}";` : '') +
    `showTipIco="${symbol}";${state ? `showTipState="1";showTipStateTxt="${state}";` : ''}}`
  );
}
const LIFT: InfosnowItem = { id: '1', name: 'Signal', number: 'A1', symbol: '10', state: 'offen' };
const RUN: InfosnowItem = { id: '2', name: 'Standard', number: '6', symbol: '14', state: 'offen' };
const parse = (items: InfosnowItem[], options?: InfosnowOptions) =>
  infosnowAdapter({ infosnow: options ?? {} }).parse({ infosnow: [LIFT, RUN, ...items].map(tip).join('') }, config).slice(2);
const run = (over: Partial<InfosnowItem>): InfosnowItem => ({ ...RUN, id: '9', name: 'Run', number: '9', ...over });

describe('Infosnow adapter', () => {
  it("dates a resort by the header of its oldest map, and doesn't guess when one has none", () => {
    const changedAt = infosnowAdapter({ a: {}, b: {} }).sourceChangedAt;
    const a = 'Fri, 25 Dec 2026 17:30:09 GMT';
    expect(changedAt({}, config, { a, b: 'Wed, 23 Dec 2026 16:00:01 GMT' })).toBe('2026-12-23T16:00:01.000Z');
    expect(changedAt({}, config, { a })).toBeUndefined();
    expect(changedAt({}, config)).toBeUndefined();
  });

  it.each([
    ['offen', 'open'],
    ['geschlossen', 'closed'],
    ['ausser Betrieb', 'closed'],
    ['in Vorbereitung', 'closed'],
    ['geschlossen Sturm/Sicht', 'closed'],
    ['some new state', 'unknown'],
    [undefined, 'unknown'],
  ])('reads %s as %s', (state, status) => {
    expect(parse([run({ state })])[0]).toMatchObject({ kind: 'run', source_name: 'Run', source_id: '9', status });
  });

  it('decodes names, and leaves out what is neither a run nor a lift', () => {
    expect(parse([run({ name: 'P&ecirc;sch&#39;s Run' }), run({ id: '10', symbol: '11' })]).map((i) => i.source_name)).toEqual(["Pêsch's Run"]);
  });

  it('gives no number to two items that share it, so that neither gets the state of the other', () => {
    expect(parse([run({ name: 'Upper' }), run({ id: '10', name: 'Lower', state: 'geschlossen' })]).map((i) => i.source_id)).toEqual([undefined, undefined]);
  });

  it('keeps pistes with one name but different colours apart, and drops true duplicates', () => {
    const lacs = (id: string, symbol: string) => run({ id, symbol, name: 'Lacs', number: undefined });
    expect(parse([lacs('20', '13'), lacs('21', '14'), lacs('22', '14')]).map((i) => i.source_id)).toEqual(['id-20', 'id-21']);
  });

  it('can key by id, with the number in the name', () => {
    expect(parse([run({}), run({ id: '10', name: 'Other' })], { key: 'id' })).toMatchObject([
      { source_id: '9', source_name: '9 Run' },
      { source_id: '10', source_name: '9 Other' },
    ]);
  });

  it('fails when the page has no states, rather than show everything as unknown', () => {
    const page = [{ ...LIFT, state: undefined }, RUN].map(tip).join('');
    expect(() => infosnowAdapter().parse({ infosnow: page }, config)).toThrow(/no lifts with a state/);
    expect(() => infosnowAdapter().parse({}, config)).toThrow(/missing "infosnow"/);
  });
});

describe('Infosnow lists', () => {
  it("reads the name of an open item, whose title has a tag in it", () => {
    const list = '<div class="panorama-card"><a href="?e=1"></a><button class="panorama-card__title">6 <span class="dot">&bull;</span>Easy run</button><img src="/x/13.svg"><i aria-label="offen" title="offen"></i></div>';
    expect(listItems(list)).toEqual([{ id: '1', number: '6', name: 'Easy run', symbol: '13', state: 'offen' }]);
  });

  it('reads a card whose state is only in its icon as closed', () => {
    const card = (id: string, title: string, icon: string) =>
      `<div class="panorama-card"><a href="?e=${id}"><img src="/x/14.svg"><span class="panorama-card__title">${title}</span>${icon}</a></div>`;
    const list = card('1', '29 &bull; Kelle', '<i aria-label="offen" title="offen"></i>') + card('2', 'Moos', '<i class="panorama-card__icon--closed"></i>');
    expect(sourceItems(listItems(list), { key: 'id' })).toMatchObject([
      { source_id: '1', source_name: '29 Kelle', status: 'open' },
      { source_id: '2', source_name: 'Moos', status: 'closed' },
    ]);
  });
});
