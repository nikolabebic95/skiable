import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('oberstdorf-kleinwalsertal');
const raw = loadFixtures('oberstdorf-kleinwalsertal');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;

describe('oberstdorf-kleinwalsertal adapter', () => {
  it('reads every lift and run of the seven mountains', () => {
    expect([count(lifts, 'open'), count(lifts, 'closed'), lifts.length]).toEqual([37, 9, 46]);
    expect([count(runs, 'open'), count(runs, 'closed'), runs.length]).toEqual([59, 41, 100]);
    expect([...new Set(items.map((i) => i.sector))]).toEqual([
      'Fellhorn', 'Kanzelwand', 'Nebelhorn', 'Söllereck', 'Heuberg', 'Ifen', 'Walmendingerhorn',
    ]);
  });

  it('reads the Crystal parks from the facilities, and nothing else there', () => {
    expect(runs.filter((r) => /Crystal|Adler|Nordwandsteig|Coaster/.test(r.source_name)).map((r) => [r.source_name, r.sector, r.status])).toEqual([
      ['Crystal Peak Fellhorn', 'Fellhorn', 'open'],
      ['Crystal Slope Fellhorn', 'Fellhorn', 'open'],
      ['Funpark Crystal Ground', 'Kanzelwand', 'open'],
    ]);
  });

  it('puts the mountain in the id, as each has its own numbers', () => {
    expect(runs.filter((r) => / 1$/.test(r.source_id ?? '')).map((r) => r.source_id)).toEqual(['Fellhorn 1', 'Nebelhorn 1', 'Söllereck 1']);
    const ids = items.map((i) => `${i.kind}:${i.source_id ?? i.source_name}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives a number used twice on a mountain no id', () => {
    const twice = runs.filter((r) => r.sector === 'Nebelhorn' && r.source_name.startsWith('7 '));
    expect(twice.map((r) => r.source_name).sort()).toEqual(['7 Talabfahrt Oberstdorf', '7 Talabfahrt Oberstdorf Skiroute']);
    expect(twice.every((r) => r.source_id === undefined)).toBe(true);
  });

  it('counts preparation as closed, and an unknown state as unknown', () => {
    const first = (tag: string) => adapter.parse({ official: raw.official.replace('>geöffnet<', `>${tag}<`) }, config)[0];
    expect(first('in Vorbereitung').status).toBe('closed');
    expect(first('Windstopp')).toMatchObject({ status: 'unknown', raw_status: 'Windstopp' });
  });

  it('reads the season and hours of each mountain', () => {
    const hours = adapter.hours!(raw, config);
    expect(hours).toHaveLength(7);
    expect(hours[0]).toEqual({ sector: 'Fellhorn', from: '2026-12-04', to: '2027-04-04', opens: '08:30', closes: '16:30' });
  });

  it('fails when the mountains or a list are missing', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow(/no mountains/);
    expect(() => adapter.parse({ official: raw.official.replace('Pisten:', 'x') }, config)).toThrow(/no runs for "Fellhorn"/);
  });
});
