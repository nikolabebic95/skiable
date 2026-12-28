import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('meiho');
const raw = loadFixtures('meiho');
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(raw.official);
const find = (id: string, from = items) => from.find((i) => (i.source_id ?? i.source_name) === id);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('meiho adapter', () => {
  it('reads the lifts and the courses, but not the parks and mogul lines beside them', () => {
    expect([count('lift', 'open'), count('lift')]).toEqual([2, 6]);
    expect([count('run', 'open'), count('run')]).toEqual([1, 12]);
    expect(find('a5000')).toMatchObject({ source_name: 'α5000', status: 'open', basis: 'partly open' });
    expect(find('第2クワッドリフト')).toMatchObject({ status: 'open', hours: { opens: '08:15', closes: '15:45' } });
    expect(items.filter((i) => /900$/.test(i.source_name)).map((i) => i.source_id)).toEqual(['b900', 'g900']);
  });

  it('gives no hours when they differ at weekends', () => {
    expect(find('第1クワッドリフト', parse(raw.official.replace('土日祝（Weekend）8:00am', '土日祝（Weekend）7:00am')))).not.toHaveProperty('hours');
  });

  it("doesn't guess at a new state, and refuses a page without any", () => {
    expect(find('a5000', parse(raw.official.replace('PARTIAL OPEN', 'STANDBY')))).toMatchObject({ status: 'unknown', raw_status: 'STANDBY' });
    expect(() => parse('<html></html>')).toThrow('meiho: lifts');
  });
});
