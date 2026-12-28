import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('kamui');
const raw = loadFixtures('kamui');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official: string, today = '2026-12-28') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const find = (id: string, from = items) => from.find((i) => (i.source_id ?? i.source_name) === id);
/** The page with other states for the gondola and the first course. */
const withStates = (lift: string, run: string) =>
  raw.official.replace('lift-status--running', `lift-status--${lift}`).replace('course-status--closed', `course-status--${run}`);

describe('kamui adapter', () => {
  it('reads the lifts with their hours, and the courses', () => {
    expect([count(items, 'lift', 'open'), count(items, 'lift', 'closed'), count(items, 'lift')]).toEqual([5, 1, 6]);
    expect([count(items, 'run', 'open'), count(items, 'run', 'closed'), count(items, 'run')]).toEqual([9, 17, 26]);
    expect(find('カムイゴンドラ')).toMatchObject({ kind: 'lift', status: 'open', hours: { opens: '09:00', closes: '15:00' } });
    expect(find('第5リフト')).toMatchObject({ status: 'closed' });
    expect(find('9')).toMatchObject({ kind: 'run', source_name: 'Gold 1', status: 'open' });
    expect(find('13')).toMatchObject({ source_name: 'Shirakaba 2', status: 'closed' });
  });

  it('takes "caution" as stopped for a lift and open for a course, and doesn\'t guess at a new state', () => {
    const caution = parse(withStates('caution', 'caution'));
    expect(find('カムイゴンドラ', caution)).toMatchObject({ status: 'closed', basis: 'temporarily stopped' });
    expect(find('1', caution)).toMatchObject({ status: 'open', basis: 'open with caution' });
    const other = parse(withStates('new', 'new'));
    expect([find('カムイゴンドラ', other)?.status, find('1', other)?.status]).toEqual(['unknown', 'unknown']);
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(raw.official, '2026-12-29');
    expect(find('カムイゴンドラ', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('第5リフト', next)).toMatchObject({ status: 'closed' });
    expect(find('9', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
  });

  it('gives the time of the last change, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T07:26:00');
    expect(() => parse('<html></html>')).toThrow('kamui: lifts');
  });
});
