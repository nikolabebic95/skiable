import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('davosklosters');
const raw = loadFixtures('davosklosters');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const closed = (list: typeof items) => list.filter((i) => i.status === 'closed').map((i) => `${i.sector}: ${i.source_name}`);

describe('davosklosters adapter', () => {
  it('reads the lifts of 25 Dec 2026, without Pischa', () => {
    expect(lifts).toHaveLength(44);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(41);
    expect(closed(lifts)).toEqual([
      'Madrisa: 6seater Chairlift Schaffürggli', 'Madrisa: 2seater Chairlift Zügenhüttli', 'Madrisa: T-bar Lift Madrisa',
    ]);
  });

  it('reads the runs of 25 Dec 2026', () => {
    expect(runs).toHaveLength(66);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(56);
    expect(closed(runs)).toEqual([
      'Parsenn Davos: 6 Skischul Run',
      'Jakobshorn: 2 Bräma (red)',
      'Rinerhorn: 7 Bodma', 'Rinerhorn: 10 Brand - Rinerhorn | Valley descent', 'Rinerhorn: 11 Rügg - Valley station Hubel',
      'Madrisa: 2 Fis', 'Madrisa: 5a Glatteggen Racecourse', 'Madrisa: 6 Ruchläger', 'Madrisa: 8 Madrisa', 'Madrisa: 10 Schlappin valley run',
    ]);
  });

  it('gives lifts their hours and drops the lift type from the name', () => {
    expect(lifts.find((l) => l.source_name === 'Furka-Zipper')?.hours).toEqual({ opens: '08:30', closes: '16:00' });
    expect(lifts.every((l) => l.hours)).toBe(true);
    expect(runs.some((r) => r.hours)).toBe(false);
  });

  it('gives every lift and every run a name of its own', () => {
    expect(new Set(items.map((i) => `${i.kind}:${i.source_name}`)).size).toBe(items.length);
  });

  it('counts a run in preparation as closed and an unfamiliar state as unknown', () => {
    const first = (state: string) =>
      adapter.parse({ ...raw, slopes: raw.slopes.replace('state-circle is-open', `state-circle ${state}`) }, config).find((i) => i.kind === 'run')?.status;
    expect(first('is-in-preparation')).toBe('closed');
    expect(first('is-something')).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ ...raw, slopes: '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({ lifts: raw.lifts }, config)).toThrow(/missing/);
  });
});
