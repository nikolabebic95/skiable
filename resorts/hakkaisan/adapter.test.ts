import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('hakkaisan');
const raw = loadFixtures('hakkaisan');
/** The fixture, read at 06:30 on 2026-12-29 in Japan, with changes. */
const parse = (change: (feed: any) => void = () => {}) => {
  const feed = JSON.parse(raw.official);
  change(feed);
  return adapter.parse({ official: JSON.stringify(feed) }, config);
};
const open = (items: SourceItem[]) => items.filter((i) => i.status === 'open').map((i) => i.source_id);
const find = (items: SourceItem[], id: string) => items.find((i) => i.source_id === id);

describe('hakkaisan adapter', () => {
  it("reads the day's states outside operating hours", () => {
    const items = parse();
    expect(items.map((i) => i.kind).filter((k) => k === 'run')).toHaveLength(11);
    expect(items).toHaveLength(15);
    expect(open(items)).toEqual(['A1', 'A3', 'A', 'D']);
    expect(find(items, 'A3')).toMatchObject({ source_name: 'ダウンヒルコース', basis: 'partly open' });
    expect(find(items, 'A')).toMatchObject({ source_name: '八海山ロープウェー', hours: { opens: '08:30', closes: '16:00' } });
  });

  it('prefers what is running at the moment', () => {
    const items = parse((f) => {
      f.lifts[0] = { ...f.lifts[0], why: undefined };
      f.lifts[1] = { ...f.lifts[1], state: 'open', why: undefined };
    });
    expect(open(items)).toEqual(['A1', 'A3', 'B', 'D']);
  });

  it.each([
    ['are for another day', (f: any) => (f.day_status.date = '2026-12-30')],
    ['are estimated', (f: any) => (f.day_status.basis = 'inferred')],
    ['are overruled by a closure', (f: any) => (f.closure = { text: '臨時休業', until: '2026-12-29' })],
  ])("doesn't take the day's states when they %s", (_why, change) => {
    expect(open(parse(change))).toEqual([]);
  });

  it("doesn't take an estimate or a missing state for a state", () => {
    const items = parse((f) => {
      f.day_status.lifts[0].basis = 'inferred';
      f.day_status.lifts[3].state = 'nodata';
    });
    expect(find(items, 'A')).toMatchObject({ status: 'unknown' });
    expect(find(items, 'D')).toMatchObject({ status: 'unknown', raw_status: 'nodata' });
  });

  it("is as old as SNOLIO's reading", () => {
    expect(adapter.updatedAt!(raw, config).toISOString()).toBe('2026-12-28T21:30:23.337Z');
    expect(() => adapter.updatedAt!({ official: '{}' }, config)).toThrow('unexpected fetched_at');
  });
});
