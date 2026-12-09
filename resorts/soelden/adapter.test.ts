import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('soelden');
const items = adapter.parse(loadFixtures('soelden'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);
const lift = (id: string) => lifts.find((l) => l.source_id === id);

describe('soelden adapter', () => {
  it('parses lifts, pistes and ski routes, excluding hiking and toboggan routes', () => {
    expect(lifts).toHaveLength(31);
    expect(runs).toHaveLength(58);
    expect(lifts.every((l) => /^[A-E]\d{2}$/.test(l.source_id ?? ''))).toBe(true);
    expect(runs.filter((r) => !r.source_id).map((r) => r.source_name)).toEqual(['Skirouten Gaislachalm']);
    expect(items.find((i) => /Rodelbahn|Panoramaweg|Winterwanderweg/.test(i.source_name))).toBeUndefined();
  });

  it('reports a partially open resort (early December)', () => {
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(19);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(31);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items with sectors', () => {
    expect(lift('C30')).toMatchObject({ source_name: '10EUB Giggijoch', status: 'open', sector: 'Giggijoch' });
    expect(lift('A10')).toMatchObject({ source_name: '8EUB Gaislachkogl I', status: 'open', sector: 'Gaislachkogl' });
    expect(lift('D53')).toMatchObject({ source_name: '8EUB Gletscherexpress', status: 'closed', sector: 'Giggijoch' });
    expect(lift('E66')).toMatchObject({ source_name: '8EUB Tiefenbach', status: 'closed', sector: 'Glacier' });
    expect(run('1')).toMatchObject({ source_name: 'Piste Nr. 1', status: 'open' });
    expect(run('2a')?.status).toBe('closed');
    expect(run('80')).toMatchObject({ source_name: 'Skiroute Nr. 80', status: 'closed' });
  });

  it('uses the more specific piste number when title and number disagree', () => {
    expect(run('22a')).toMatchObject({ source_name: 'Piste Nr. 22a', status: 'open' });
    expect(run('22')).toMatchObject({ source_name: 'Piste Nr. 22', status: 'open' });
    expect(run('19a')).toMatchObject({ source_name: 'Piste Nr. 19', status: 'open' });
    expect(run('19')).toMatchObject({ source_name: 'Piste Nr. 19', status: 'closed' });
  });

  it('maps intermaps status codes', () => {
    const feed = (status: string) => JSON.stringify({ lifts: [{ status, popup: { title: 'L', number: 'A10' } }], slopes: [{ status: 'open', popup: { title: 'Piste Nr. 1' } }] });
    const statusOf = (s: string) => adapter.parse({ intermaps: feed(s) }, config).find((i) => i.kind === 'lift')?.status;
    expect(statusOf('open')).toBe('open');
    expect(statusOf('in_preparation')).toBe('closed');
    expect(statusOf('out_of_order')).toBe('closed');
    expect(statusOf('unknown')).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ intermaps: '<html>nope</html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
