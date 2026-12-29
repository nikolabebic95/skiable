import { describe, expect, it, vi } from 'vitest';
import { yukiyamaAdapter } from './yukiyama.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const feed = (...items: Record<string, unknown>[]) => JSON.stringify({ results: items.map((i, id) => ({ id, name: `${id}`, ...i })) });
const config = (keys: string[], optional: boolean) => ({ status_sources: keys.map((key) => ({ key, optional })) }) as unknown as ResortConfig;
const single = (lifts: string, courses: string) => yukiyamaAdapter('test').parse({ lifts, courses }, config(['lifts', 'courses'], false));

const lifts = feed({ status: 'OPERATING' });
const courses = feed({ status: 'OPEN' });

describe('yukiyama adapter', () => {
  it('counts what is waiting or stopped as closed and what runs slowly or is partly open as open', () => {
    const items = single(
      feed(...['OPERATING', 'OPERATION_SLOWED', 'STANDBY', 'OPERATION_TEMPORARILY_SUSPENDED', 'SUSPENDED', 'TODAY_CLOSED', 'NEW'].map((status) => ({ status }))),
      feed({ status: 'OPEN' }, { status: 'OPEN', comment: '一部滑走可能' }, { status: 'CLOSED', comment: '一部滑走可能' }, { status: 'HOLD' }, { status: 'COMING_SOON' }),
    );
    expect(items.map((i) => [i.status, i.basis])).toEqual([
      ['open', undefined],
      ['open', 'running slowly'],
      ['closed', 'waiting to start'],
      ['closed', 'temporarily stopped'],
      ['closed', undefined],
      ['closed', 'closed for the day'],
      ['unknown', undefined],
      ['open', undefined],
      ['open', 'partly open'],
      ['closed', undefined],
      ['closed', 'temporarily closed'],
      ['closed', 'not open yet'],
    ]);
  });

  it('reads full-width times, but not placeholders or the old hours of a lift out of service', () => {
    const at = (status: string, start_time: string, end_time: string) => ({ status, start_time, end_time });
    const items = single(feed(at('OPERATING', '９:00', '16:30'), at('SUSPENDED', '9:00', '16:30'), at('STANDBY', '1:00', '1:05')), courses);
    expect(items.slice(0, 3).map((i) => i.hours)).toEqual([{ opens: '09:00', closes: '16:30' }, undefined, undefined]);
  });

  it('refuses a feed without a state it knows', () => {
    expect(() => single(feed(), courses)).toThrow('test: "lifts": nothing with a state');
    expect(() => single(lifts, feed({ status: 'NEW' }))).toThrow('test: "courses": nothing with a state');
  });

  it('keeps the other areas when one fails, and says which failed', () => {
    const { parse } = yukiyamaAdapter('test', { 1: 'North', 2: 'South' });
    const all = config(['lifts_1', 'courses_1', 'lifts_2', 'courses_2'], true);
    const failed = vi.fn();
    expect(parse({ lifts_1: lifts, courses_1: courses, lifts_2: '<html>' }, all, failed)).toMatchObject([
      { kind: 'lift', sector: 'North', source_key: 'lifts_1' },
      { kind: 'run', sector: 'North', source_key: 'courses_1' },
    ]);
    expect(failed.mock.calls.map(([key]) => key)).toEqual(['lifts_2']);
    expect(() => parse({}, all, failed)).toThrow('test: no lifts or courses from any area');
  });

  it('gives the last change in any area', () => {
    const at = (updateDate: string | null) => feed({ status: 'OPEN', updateDate });
    const { sourceChangedAt } = yukiyamaAdapter('test');
    expect(sourceChangedAt({ a: at('2026-12-26T01:00:00.000000Z'), b: at('2026-12-28T01:00:00.000000Z'), c: at(null) })).toBe('2026-12-28T01:00:00.000000Z');
    expect(sourceChangedAt({ a: at(null) })).toBeUndefined();
  });
});
