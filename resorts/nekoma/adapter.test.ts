import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('nekoma');
const raw = loadFixtures('nekoma');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official: string, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const find = (id: string, from: SourceItem[]) => from.find((i) => i.source_id === id);
/** The page with other states for the first lift and the first course. */
const withStates = (lift: string, run: string) => raw.official.replace('alt="circle"', `alt="${lift}"`).replace('statusStat_open is-open', `statusStat_open ${run}`);

// The page's date has no year.
beforeAll(() => vi.useFakeTimers({ now: new Date('2026-12-28T21:00:00Z'), toFake: ['Date'] }));
afterAll(() => vi.useRealTimers());

describe('nekoma adapter', () => {
  it('reads the lifts with their hours, and the courses and parks', () => {
    const items = parse(raw.official);
    expect([count(items, 'lift', 'open'), count(items, 'lift', 'closed'), count(items, 'lift')]).toEqual([6, 9, 15]);
    expect(items.filter((i) => i.source_id?.startsWith('course_'))).toHaveLength(37);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([11, 54]);
    expect(find('デビルキャットチェア', items)).toMatchObject({ kind: 'lift', source_name: 'Devil cat chair', sector: 'North', hours: { opens: '08:30', closes: '15:30' } });
    expect(find('course_59', items)).toMatchObject({ kind: 'run', source_name: 'Devil1', status: 'open', sector: 'North' });
    expect(find('course_09', items)).toMatchObject({ source_name: 'Datto', status: 'closed', sector: 'South' });
  });

  it('takes "on hold" as closed, though its class says partly closed, and doesn\'t guess at a new state', () => {
    expect(find('course_59', parse(withStates('circle', 'is-partialyclose')))).toMatchObject({ status: 'closed', basis: 'on hold' });
    const other = parse(withStates('triangle', 'is-new'));
    expect([find('デビルキャットチェア', other)?.status, find('course_59', other)?.status]).toEqual(['unknown', 'unknown']);
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(raw.official, '2026-12-30');
    expect(find('デビルキャットチェア', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-29' });
    expect(find('course_59', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-29' });
  });

  it('gives the time of the last change, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T05:34:00');
    expect(() => parse('<html></html>')).toThrow('nekoma: lifts');
  });
});
