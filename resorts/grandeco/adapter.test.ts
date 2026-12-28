import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('grandeco');
const raw = loadFixtures('grandeco');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official = raw.official, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);

describe('grandeco adapter', () => {
  it('reads the lifts with their hours, and the courses without the parks', () => {
    const items = parse();
    expect([count(items, 'lift', 'open'), count(items, 'lift')]).toEqual([4, 4]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([5, 11]);
    expect(find('第一クワッドリフト')).toMatchObject({ status: 'open', hours: { opens: '08:30', closes: '15:30' } });
    expect([find('Main Street')?.status, find('Alpen')?.status]).toEqual(['open', 'closed']);
  });

  it('takes a partly open course as open, and doesn\'t guess at a new state', () => {
    expect(find('Hotel Road')).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(find('Hotel Road', parse(raw.official.replace('-soso', '-new')))?.status).toBe('unknown');
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(raw.official, '2026-12-30');
    expect(find('ゴンドラ', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-29' });
    expect(find('Main Street', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-29' });
  });

  it('gives the time of the last change, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T06:13:12');
    expect(() => parse('<html></html>')).toThrow('grandeco: lifts');
  });
});
