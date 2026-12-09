import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('badkleinkirchheim');
const items = adapter.parse(loadFixtures('badkleinkirchheim'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.filter((r) => r.source_id === id);
const lift = (id: string) => lifts.find((l) => l.source_id === id);

describe('badkleinkirchheim adapter', () => {
  it('parses lifts, pistes and ski routes, excluding the trail, toboggan run and speed track', () => {
    expect(lifts).toHaveLength(23);
    expect(runs).toHaveLength(37);
    expect(lifts.every((l) => /^\d{1,2}$/.test(l.source_id ?? ''))).toBe(true);
    expect(runs.filter((r) => !r.source_id).map((r) => r.source_name)).toEqual(['Übungshang Bach', 'Übungshang Sonnleitn', 'Übungshang St. Oswald', 'Übungshang Star']);
    expect(items.find((i) => /Loipe|Rodelbahn|Speedstrecke/.test(i.source_name))).toBeUndefined();
  });

  it('reports a partially open resort (early December, St. Oswald side open)', () => {
    expect(lifts.filter((l) => l.status === 'open').map((l) => l.source_id)).toEqual(['22', '24', '25', '19', '20', '21', '23']);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(10);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items', () => {
    expect(lift('22')).toMatchObject({ source_name: '22 Biosphärenparkbahn Brunnach', status: 'open' });
    expect(lift('1')).toMatchObject({ source_name: '1 Kaiserburgbahn I', status: 'closed' });
    expect(lift('14')).toMatchObject({ source_name: '14 Priedröflift', status: 'closed', raw_status: 'in_preparation' });
    expect(lift('17')).toMatchObject({ source_name: 'Nockalmbahn', status: 'closed' });
    expect(run('21')).toEqual([expect.objectContaining({ source_name: '21 Radentheiner Streif', status: 'open' })]);
    expect(run('1T')).toEqual([expect.objectContaining({ source_name: '1T Talabfahrt Kaiserburg', status: 'closed' })]);
    expect(run('22a')).toEqual([expect.objectContaining({ source_name: '22a Verbindung Rosennockabfahrt', status: 'closed' })]);
  });

  it('takes the piste number from the title where popup.number disagrees', () => {
    expect(run('14')).toEqual([expect.objectContaining({ source_name: '14 Thermenabfahrt' })]);
    expect(run('14T')).toEqual([]);
    expect(run('16')).toEqual([expect.objectContaining({ source_name: '16/a Priedröfabfahrt' })]);
  });

  it('maps intermaps status codes', () => {
    const feed = (status: string) => JSON.stringify({ lifts: [{ status, popup: { title: '1 L', number: '1' } }], slopes: [{ status: 'open', popup: { title: '1 R' } }] });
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
