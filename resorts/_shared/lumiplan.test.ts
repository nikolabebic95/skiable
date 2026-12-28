import { describe, expect, it } from 'vitest';
import { lumiplanAdapter } from './lumiplan.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'Europe/Paris' } as ResortConfig;
const adapter = lumiplanAdapter();

type Item = [name: string, type: string, state: string, hours?: [string, string]];
const list = (title: string, items: Item[]) =>
  [
    `<div class="POI_title"><div class="title">${title}</div></div>`,
    ...items.map(
      ([name, type, state, hours]) =>
        `<div class="POI_info"><img src="image/type/${type}.svg" class="img_type"><span class="nom">${name}</span>${
          hours ? `<div class="heure"><span>${hours[0]}</span>\r\n<span>-</span>\r\n<span>${hours[1]}</span></div>` : ''
        }<img src="image/etats/lp_runway_trail_${state}.svg" alt="statut ouverture"></div>`,
    ),
  ].join('\r\n');
const sector = (name: string, runs: Item[], lifts: Item[]) =>
  `<div class="meteo_card">\r\n<h2 class="bloc_title_text">${name}</h2>\r\n${list('Remontées Mécaniques', lifts)}${list('Pistes de ski alpin', runs)}</div>`;
const page = (sectors: string, before = '') => ({ lumiplan: `${before}<div class="bloc_pistes_remontees">${sectors}</div>` });
const BASIC = sector('BAS', [['Jas', 'DOWNHILL_SKIING_BLUE', 'opened']], [['TC Jas', 'GONDOLA', 'closed']]);

describe('Lumiplan adapter', () => {
  it.each([
    ['opened', 'open', undefined],
    ['scheduled', 'closed', 'planned to open'],
    ['delayed', 'closed', 'opening delayed'],
    ['on_hold', 'closed', 'stopped'],
    ['closed', 'closed', undefined],
    ['out_period', 'closed', 'out of season'],
    ['something_new', 'unknown', undefined],
  ])('reads %s as %s', (state, status, basis) => {
    const item = adapter.parse(page(BASIC + sector('HAUT', [['Mur', 'DOWNHILL_SKIING_BLACK', state]], [])), config).at(-1);
    expect(item).toMatchObject({ kind: 'run', source_name: 'Mur', sector: 'HAUT', status });
    expect(item?.basis).toBe(basis);
  });

  it('refuses the evening forecast, which draws planned items as open', () => {
    expect(() => adapter.parse(page(BASIC, '<span class="intro_maj_nuit">Prévisions</span>'), config)).toThrow(/evening/);
  });

  it('refuses a page without states it knows', () => {
    expect(() => adapter.parse(page(sector('BAS', [['Jas', 'DOWNHILL_SKIING_BLUE', 'x']], [['TC Jas', 'GONDOLA', 'opened']])), config)).toThrow(/no runs/);
  });

  it('takes only the listed sectors, and fails when one is gone', () => {
    const both = page(BASIC + sector('HAUT', [['Mur', 'DOWNHILL_SKIING_BLACK', 'opened']], []));
    expect(lumiplanAdapter({ sectors: ['BAS'] }).parse(both, config).map((i) => i.source_name)).toEqual(['TC Jas', 'Jas']);
    expect(() => lumiplanAdapter({ sectors: ['BAS', 'MILIEU'] }).parse(both, config)).toThrow(/MILIEU/);
  });

  it('joins a sector title that comes in two parts, so that two operators can have a sector of the same name', () => {
    const two = (operator: string, run: string) => BASIC.replace('>BAS<', `>${operator} -</h2><h2 class="bloc_title_text">VILLAGE<`).replace('>Jas<', `>${run}<`);
    const items = lumiplanAdapter({ sectors: ['Nord - VILLAGE'] }).parse(page(two('Nord', 'Mur') + two('Sud', 'Bois')), config);
    expect(items.map((i) => [i.sector, i.source_name])).toEqual([['Nord - VILLAGE', 'TC Jas'], ['Nord - VILLAGE', 'Mur']]);
  });

  it('leaves out what is neither a lift nor a piste', () => {
    const extras = sector('HAUT', [['Snowpark', 'SNOWPARK', 'opened'], ['Boucle', 'CROSS_COUNTRY_SKIING_GREEN', 'opened']], []);
    expect(adapter.parse(page(BASIC + extras), config)).toHaveLength(2);
  });

  it('adds the sector to a name that two runs share, but not to a lift with that name', () => {
    const shared = sector('BAS', [['Écuries', 'DOWNHILL_SKIING_RED', 'opened']], [['Ecuries', 'CHAIRLIFT', 'opened']]) + sector('HAUT', [['ECURIES', 'DOWNHILL_SKIING_GREEN', 'closed']], []);
    expect(adapter.parse(page(shared), config).map((i) => i.source_name)).toEqual(['Ecuries', 'Écuries (BAS)', 'ECURIES (HAUT)']);
  });

  it('reads the hours where there are any', () => {
    const items = adapter.parse(page(sector('BAS', [['Jas', 'DOWNHILL_SKIING_BLUE', 'opened']], [['TC Jas', 'GONDOLA', 'opened', ['09:00', '17:05']]])), config);
    expect(items.map((i) => i.hours)).toEqual([{ opens: '09:00', closes: '17:05' }, undefined]);
  });
});
