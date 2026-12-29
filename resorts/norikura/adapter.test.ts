import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('norikura');
const raw = loadFixtures('norikura');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official = raw.official, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);

describe('norikura adapter', () => {
  it('reads the lifts with their hours, and the courses', () => {
    const items = parse();
    expect([count(items, 'lift', 'closed'), count(items, 'lift')]).toEqual([4, 4]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([4, 16]);
    expect(find('夢の平クワッドリフト')).toMatchObject({ status: 'closed', basis: 'being prepared', hours: { opens: '09:00', closes: '16:10' } });
    expect([find('ヨーデル')?.status, find('すずらん')?.status]).toEqual(['open', 'closed']);
  });

  it('reads a running lift, and doesn\'t guess at a new state', () => {
    const withLift = (css: string) => find('夢の平クワッドリフト', parse(raw.official.replace('-standby', css)));
    expect([withLift('-running')?.status, withLift('-new')?.status]).toEqual(['open', 'unknown']);
  });

  it('dates the lifts and the courses separately', () => {
    const liftsYesterday = parse(raw.official.replace('-standby', '-running').replace('2026.12.29', '2026.12.28'));
    expect(find('夢の平クワッドリフト', liftsYesterday)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('ヨーデル', liftsYesterday)?.basis).toBeUndefined();
    const runsYesterday = parse(raw.official.replace('datetime="2026-12-29', 'datetime="2026-12-28'));
    expect(find('ヨーデル', runsYesterday)).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
  });

  it('gives the later of the two times, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T07:27:00');
    expect(adapter.sourceChangedAt!({ official: raw.official.replace('T07:26:33', 'T09:26:33') }, config)).toBe('2026-12-29T09:26:33');
    expect(() => parse('<html></html>')).toThrow('norikura: lifts');
  });
});
