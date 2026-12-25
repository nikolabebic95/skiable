import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('skiwelt');
const raw = loadFixtures('skiwelt');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;
const lift = (id: string) => lifts.find((i) => i.source_id === id);
const run = (name: string) => runs.find((i) => i.source_name === name);

describe('skiwelt adapter', () => {
  it('counts lifts and slopes as open the way skiwelt.at does', () => {
    expect([lifts.length, count(lifts, 'open'), count(lifts, 'closed')]).toEqual([83, 68, 15]);
    expect([runs.length, count(runs, 'open'), count(runs, 'closed')]).toEqual([229, 159, 70]);
    expect(count(lifts, 'open')).toBe(JSON.parse(raw.lifts).count.open);
    expect(count(runs, 'open')).toBe(JSON.parse(raw.slopes).count.open);
  });

  it('reads number, name and status', () => {
    expect(lift('1')).toMatchObject({ source_name: '6er Gondelbahn Hochbrixen', status: 'open' });
    expect(lift('7')).toMatchObject({ source_name: 'Filzbodenbahn', status: 'closed' });
    expect(run('Südhang Abfahrten')).toMatchObject({ source_id: '66', status: 'open' });
    expect(run('Skimovie Strecke')).toMatchObject({ source_id: '66', status: 'closed' });
    expect(run('Funslope')?.source_id).toBeUndefined();
  });

  it('counts "partly open" and "opens tomorrow" as closed, like the site', () => {
    expect(lift('84')).toMatchObject({ raw_status: 'openedpartly', status: 'closed' });
    expect(lift('73')).toMatchObject({ raw_status: 'openedtomorrow', status: 'closed' });
    expect(run('Hochfeld I-Schwoich')).toMatchObject({ raw_status: '10', status: 'closed' });
  });

  it('keeps every item, as unknown, when the lists have no status', () => {
    const blank = adapter.parse({
      lifts: raw.lifts.replace(/"state":\s*"[^"]*"/g, '"state":"none"'),
      slopes: raw.slopes.replace(/"status":\s*\d+/g, '"status":0'),
    }, config);
    expect(blank).toHaveLength(items.length);
    expect(count(blank, 'unknown')).toBe(items.length);
  });

  it('lists only the SkiWelt villages, no KitzSki', () => {
    const regions = new Set([
      ...JSON.parse(raw.lifts).items.map((l: { region: { title: string } }) => l.region.title),
      ...JSON.parse(raw.slopes).facilities.map((s: { region: string }) => s.region),
    ]);
    expect([...regions].filter((r) => !r.startsWith('SkiWelt '))).toEqual([]);
    expect(items.some((i) => /Streif-Rennstrecke|Hahnenkamm|Pengelstein|Resterhöhe/.test(i.source_name))).toBe(false);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ slopes: raw.slopes }, config)).toThrow(/missing "lifts"/);
    expect(() => adapter.parse({ lifts: raw.lifts }, config)).toThrow(/missing "slopes"/);
    expect(() => adapter.parse({ ...raw, lifts: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ ...raw, slopes: '{"facilities":[]}' }, config)).toThrow(/no "facilities"/);
  });
});
