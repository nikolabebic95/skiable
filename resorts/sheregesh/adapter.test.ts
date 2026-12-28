import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sheregesh');
const raw = loadFixtures('sheregesh');
const items = adapter.parse(raw, config);
const find = (id: string, from = items) => from.find((i) => i.source_id === id);

describe('sheregesh adapter', () => {
  it('reads every lift with its sector, without the description', () => {
    expect(items).toHaveLength(20);
    expect(items.filter((i) => i.status === 'closed').map((i) => i.source_name)).toEqual(['Панорама', 'Бугель нижний "Sky Way"', 'Рыжая']);
    expect(find('1')).toMatchObject({ kind: 'lift', source_name: 'Стрела Шории', status: 'open', sector: 'Сектор Е' });
  });

  it('gives the time the states were collected, not the time of the fetch, and the general hours', () => {
    expect(adapter.updatedAt!(raw, config)).toEqual(new Date('2026-12-25T02:22:00Z')); // 09:22 in Sheregesh
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:00', closes: '16:45' }]);
  });

  it('leaves a lift without data unknown and refuses a page without states or their time', () => {
    const noData = adapter.parse({ official: raw.official.replace('/red.', '/nd.') }, config);
    expect(find('4', noData)).toMatchObject({ source_name: 'Панорама', status: 'unknown', raw_status: 'nd' });
    expect(() => adapter.parse({ official: '<p>Технические работы</p>' }, config)).toThrow('sheregesh: no lifts');
    expect(() => adapter.updatedAt!({ official: '<p>Технические работы</p>' }, config)).toThrow('sheregesh: no time');
  });
});
