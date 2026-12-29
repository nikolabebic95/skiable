import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('furano');
const raw = loadFixtures('furano');
const parse = (feed: unknown = JSON.parse(raw.official), today = '2026-12-28') =>
  adapter.parse({ official: JSON.stringify(feed) }, config, undefined, today);
const items = parse();
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, id: string, from: SourceItem[] = items) => from.find((i) => i.kind === kind && i.source_id === id);
/** The feed with other states for the ropeway and the first course. */
const withState = (status: number) => {
  const feed = JSON.parse(raw.official);
  feed.lgrs.find((l: { id: string }) => l.id === 'A').status = status;
  feed.courses.find((c: { id: string }) => c.id === 'A1-1').status = status;
  return parse(feed);
};

describe('furano adapter', () => {
  it('reads the course parts, and the lifts with their hours', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('lift', 'open'), count('lift', 'closed')]).toEqual([37, 12, 9, 2]);
    expect(items).toHaveLength(60);
    expect(find('run', 'PZ-2')).toMatchObject({ status: 'closed' });
    expect(find('run', 'E1-2')).toMatchObject({ status: 'open', raw_status: '1' });
    expect(find('lift', 'A')).toMatchObject({ source_name: 'Furano Ropeway', status: 'open', sector: 'Furano Zone', hours: { opens: '08:30', closes: '15:20' } });
    expect(find('lift', '2')).toMatchObject({ sector: 'Kitanomine Zone', hours: { opens: '09:00', closes: '15:30', note: 'closed 12:00–13:00' } });
  });

  it.each([
    [2, { status: 'closed', basis: 'high wind' }, { status: 'open', basis: 'night skiing' }],
    [3, { status: 'closed', basis: 'mechanical failure' }, { status: 'closed' }],
    [4, { status: 'closed', basis: 'maintenance' }, { status: 'unknown' }],
    [9, { status: 'unknown', raw_status: '9' }, { status: 'unknown', raw_status: '9' }],
  ])('reads state %i of a lift and of a course', (state, lift, run) => {
    const other = withState(state);
    expect(find('lift', 'A', other)).toMatchObject(lift);
    expect(find('run', 'A1-1', other)).toMatchObject(run);
  });

  it("doesn't take yesterday's running lifts for today's, nor a feed without a date", () => {
    const next = parse(undefined, '2026-12-29');
    expect(find('lift', 'A', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('lift', '1', next)).toMatchObject({ status: 'closed' });
    expect(find('run', 'A1-1', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
    expect(() => parse({ ...JSON.parse(raw.official), info: { data: '' } })).toThrow('furano: no date');
  });

  it("takes the time of the last change from the file's header", () => {
    expect(adapter.sourceChangedAt!(raw, config, { official: 'Sun, 27 Dec 2026 21:40:09 GMT' })).toBe('2026-12-27T21:40:09.000Z');
    expect(adapter.sourceChangedAt!(raw, config, {})).toBeUndefined();
  });
});
