import { describe, expect, it } from 'vitest';
import { grandvaliraResortsAdapter } from './grandvalira-resorts.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'Europe/Andorra' } as ResortConfig;
const adapter = grandvaliraResortsAdapter();

type Item = [name: string, label: string];
const badge = ([name, label]: Item) =>
  `<div class="badge"><span class="badge__label">${name}</span><span class="badge__debutant" aria-label="Debutant zone"></span><span class="badge__icon" aria-label="${label}"></span></div>`;
const pane = (title: string, items: Item[]) =>
  `<div class="board-pane"><div class="progress-bar"><label>${title}</label></div>${items.map(badge).join('\r\n')}</div>`;
const sector = (name: string, slopes: Item[], facilities: Item[], more = '') =>
  `<details class="board-details"><summary>${badge([name, `${name} / Opened`])}</summary>${pane('Facilities', facilities)}${pane('Slopes', slopes)}${more}</details>`;
const page = (sectors: string, subtitle = 'Last update: Mon, 28/12/2026 - 13:34') => ({ official: `<span class="board-panel__subtitle">${subtitle}</span>${sectors}` });
const BASIC = sector('Pal', [['El Beç', 'Slope Blue - Opened']], [['La Serra II', 'Chairlift - Closed']]);

describe('Grandvalira Resorts adapter', () => {
  it.each([
    ['Opened', 'open', undefined],
    ['Enabled', 'open', undefined],
    ['Partially opened', 'open', 'partly open'],
    ['Opening foreseen', 'closed', 'expected to open'],
    ['Closed', 'closed', undefined],
    ['In maintenance', 'closed', 'in maintenance'],
    ['Winter equipment', 'unknown', undefined],
  ])('reads %s as %s', (state, status, basis) => {
    const item = adapter.parse(page(BASIC + sector('Arinsal', [['L&#039;Estadi', `Slope Red - ${state}`]], [])), config).at(-1);
    expect(item).toMatchObject({ kind: 'run', source_name: "L'Estadi", sector: 'Arinsal', status });
    expect(item?.basis).toBe(basis);
  });

  it('reads a lift between sectors only if it is named', () => {
    const raw = page(BASIC + pane('Connections between sectors', [['Cable car', 'Closed'], ['Pal - Arinsal', 'Opened']]));
    const lifts = (a: typeof adapter) => a.parse(raw, config).filter((i) => i.kind === 'lift').map((i) => [i.source_name, i.status]);
    expect(lifts(adapter)).toEqual([['La Serra II', 'closed']]);
    expect(lifts(grandvaliraResortsAdapter({ alsoLifts: ['Cable car'] }))).toEqual([['La Serra II', 'closed'], ['Cable car', 'closed']]);
  });

  it('reads only the lifts and the runs', () => {
    const more = pane('Snowshoes', [['Cabirol', 'Enabled']]) + pane('Snowparks', [['Snowpark', 'Opened']]);
    expect(adapter.parse(page(sector('Pal', [['El Beç', 'Slope Blue - Opened']], [['Setúria', 'Chairlift - Opened']], more)), config).map((i) => [i.kind, i.source_name])).toEqual([
      ['lift', 'Setúria'],
      ['run', 'El Beç'],
    ]);
  });

  it('also reads the snowparks and fun runs a resort asks for', () => {
    const more = pane('Snowparks', [['Snowpark', 'Partially opened'], ['Sunset Park', 'Opened']]) + pane('Children tracks', [['Bosc', 'Closed']]);
    const withExtras = grandvaliraResortsAdapter({ alsoRuns: ['Snowpark', 'Bosc'] });
    expect(withExtras.parse(page(BASIC + sector('Arinsal', [], [], more)), config).slice(2).map((i) => [i.kind, i.source_name, i.status])).toEqual([
      ['run', 'Snowpark', 'open'],
      ['run', 'Bosc', 'closed'],
    ]);
  });

  it('tells runs with the same name apart by sector, and within a sector by colour', () => {
    const shared =
      sector('Pal', [['La Tossa', 'Slope Blue - Opened'], ['Coll', 'Slope Blue - Opened'], ['Coll', 'Slope Red - Closed']], [['La Tossa', 'Ski-tow - Opened']]) +
      sector('Arinsal', [['La Tossa', 'Slope Red - Opened']], []);
    expect(adapter.parse(page(shared), config).map((i) => i.source_name)).toEqual(['La Tossa', 'La Tossa (Pal)', 'Coll (Pal, blue)', 'Coll (Pal, red)', 'La Tossa (Arinsal)']);
  });

  it('refuses a page without states it knows', () => {
    expect(() => adapter.parse(page(sector('Pal', [['El Beç', 'Verd - Obert']], [['Setúria', 'Chairlift - Opened']])), config)).toThrow(/no runs/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });

  it('reads the update time, day first', () => {
    expect(adapter.sourceChangedAt(page(BASIC, 'Last update: Tue, 05/01/2027 - 08:10'), config)).toBe('2027-01-05T08:10:00');
    expect(adapter.sourceChangedAt(page(BASIC, ''), config)).toBeUndefined();
  });
});
