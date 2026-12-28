import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('rosakhutor');
const raw = loadFixtures('rosakhutor');
const items = adapter.parse(raw, config);
const find = (kind: string, name: string, from = items) => from.find((i) => i.kind === kind && i.source_name === name);

describe('rosakhutor adapter', () => {
  it('reads every lift and trail with the state its colour stands for', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(29);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(72);
    expect(find('lift', 'Стрела')).toMatchObject({ status: 'closed', basis: 'planned to open' });
    expect(find('run', 'Б 52 выше 1350')).toMatchObject({ status: 'closed', basis: 'planned to open' });
    expect(find('run', 'Роза Стар ниже 1170')).toMatchObject({ status: 'closed', basis: 'closed at the moment' });

    const day = adapter.parse({ ...raw, lifts: raw.lifts.replace('lifts_svg--yellow', 'lifts_svg--green').replace('lifts_svg--grey', 'lifts_svg--blue') }, config);
    expect(find('lift', 'Олимпия', day)).toMatchObject({ status: 'open' });
    expect(day.filter((i) => i.status === 'unknown')).toHaveLength(1);
  });

  it("gives skiers' hours, not walkers', and none where the page leaves them out", () => {
    expect(find('lift', 'Олимпия')!.hours).toEqual({ opens: '08:15', closes: '18:00', note: 'to the summit until 15:15' });
    expect(find('lift', 'Заповедный лес')!.hours).toEqual({ opens: '08:30', closes: '16:30', last_ascent: '16:00' });
    expect(find('lift', 'Эдельвейс')!.hours).toEqual({ opens: '09:05', closes: '15:40' });
    expect(find('lift', 'Шале')!.hours).toBeUndefined();
  });

  it('leaves the evening rides to the Olympic village out of the resort-wide hours', () => {
    const [day] = adapter.hours!(raw, config, '2026-12-28');
    expect(day.closes! < '18:00').toBe(true);
  });

  it('refuses a page without states', () => {
    expect(() => adapter.parse({ ...raw, trails: '<p>Технические работы</p>' }, config)).toThrow('rosakhutor: no trails');
  });
});
