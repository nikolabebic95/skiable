import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('saintlary');
const raw = loadFixtures('saintlary');

describe('saintlary adapter', () => {
  const items = adapter.parse(raw, config);
  const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

  it('reads the runs and lifts of every sector', () => {
    expect([count('run', 'open'), count('run')]).toEqual([20, 59]);
    expect([count('lift', 'open'), count('lift')]).toEqual([12, 24]);
    expect(new Set(items.map((i) => i.sector)).size).toBe(4);
  });

  it('drops the full stop from lift names', () => {
    expect(items.filter((i) => i.source_name.endsWith('.'))).toEqual([]);
  });

  it.each([
    ['open', 'open', undefined],
    ['closed', 'closed', undefined],
    ['prepare', 'closed', 'being prepared'],
    ['something-new', 'unknown', undefined],
  ])('reads the state "%s" as %s', (state, status, basis) => {
    const page = { official: raw.official.replace(/(Lita\..*?class="status )[^"]*/, `$1${state}`) };
    const item = adapter.parse(page, config).find((i) => i.source_name === 'Lita');
    expect([item?.status, item?.basis]).toEqual([status, basis]);
  });

  it('refuses a page without the lifts', () => {
    expect(() => adapter.parse({ official: raw.official.replace(/<li class="item"><.*/g, '') }, config)).toThrow(/no lifts/);
  });
});
