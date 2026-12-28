import { describe, expect, it } from 'vitest';
import { aramonAdapter } from './aramon.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'Europe/Madrid' } as ResortConfig;
const adapter = aramonAdapter();

type Item = [name: string, state: string];
const list = (title: string, items: Item[]) =>
  `<div class="score-list"><p class="score-list__title">${title}</p><div class="score-list__content">${items
    .map(([name, state]) => `<div class="score-item"><span class="score-item__text">${name}</span><div class="tag-legend tag-legend--${state}"><span class="tag-legend__value-text">Azul</span></div></div>`)
    .join('\r\n')}</div></div>`;
const sector = (name: string, runs: Item[], lifts: Item[]) =>
  `<div class="section-faqs__item"><h3 class="section-faqs__question">${name}</h3>${list('Pistas', runs)}${list('Remontes', lifts)}</div>`;
const page = (sectors: string, { title = 'Parte de nieve diario', issued = 'Emitido a las 9:46 h del 25 de diciembre de 2026' } = {}) => ({
  aramon: `<h1 class="intro-page__title">${title}</h1><p class="intro-page__desc">${issued}</p>${list('Pistas', [['Summary', 'open']])}<div id="sectors">${sectors}</div>`,
});
const BASIC = sector('Portalet', [['Corona', 'open']], [['Batallero', 'close']]);

describe('Aramón adapter', () => {
  it.each([
    ['open', 'open', undefined],
    ['warning', 'open', 'partly open'],
    ['process', 'closed', 'being prepared to open'],
    ['close', 'closed', undefined],
    ['something-new', 'unknown', undefined],
  ])('reads %s as %s', (state, status, basis) => {
    const item = adapter.parse(page(BASIC + sector('Anayet', [['Midi', state]], [])), config).at(-1);
    expect(item).toMatchObject({ kind: 'run', source_name: 'Midi', sector: 'Anayet', status });
    expect(item?.basis).toBe(basis);
  });

  it('refuses the forecast for tomorrow, which has the same layout', () => {
    expect(() => adapter.parse(page(BASIC, { title: 'Previsión de apertura para mañana' }), config)).toThrow(/mañana/);
  });

  it('refuses a page without states it knows', () => {
    expect(() => adapter.parse(page(sector('Portalet', [['Corona', 'x']], [['Batallero', 'open']])), config)).toThrow(/no runs/);
  });

  it('adds the sector to a name that two runs share, but not to a lift with that name', () => {
    const shared = sector('Petrosos', [['Funny Track', 'open']], [['Funny Track', 'open']]) + sector('Izas', [['Funny track', 'close']], []);
    expect(adapter.parse(page(shared), config).map((i) => i.source_name)).toEqual(['Funny Track (Petrosos)', 'Funny Track', 'Funny track (Izas)']);
  });

  it.each([
    ['Emitido a las 9:46 h del 25 de diciembre de 2026', '2026-12-25T08:46:00.000Z'],
    ['Emitido a las 12:05 h del 3 de abril de 2027', '2027-04-03T10:05:00.000Z'],
  ])('reads "%s" in the resort\'s time', (issued, iso) => {
    expect(adapter.updatedAt(page(BASIC, { issued }), config).toISOString()).toBe(iso);
  });
});
