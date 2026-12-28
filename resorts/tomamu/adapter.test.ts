import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('tomamu');
const raw = loadFixtures('tomamu');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official: string, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const find = (id: string, from = items) => from.find((i) => i.source_id === id);
/** The page with another state for the gondola and the first course. */
const withState = (state: string) => raw.official.replace('unkai is-stopped', `unkai is-${state}`).replace('lv02 is-running', `lv02 is-${state}`);

describe('tomamu adapter', () => {
  it('reads the lifts, stopped for the night, and the courses', () => {
    expect([count(items, 'lift', 'closed'), count(items, 'lift')]).toEqual([6, 6]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([29, 29]);
    expect(find('unkai')).toMatchObject({ kind: 'lift', source_name: '雲海ゴンドラ' });
    expect(find('c02')).toMatchObject({ kind: 'run', source_name: 'グローリー', raw_status: 'OPEN 非圧雪 [日中]' });
  });

  it("knows the page's other states, and doesn't guess at a new one", () => {
    expect(find('unkai', parse(withState('running')))).toMatchObject({ status: 'open' });
    expect(find('unkai', parse(withState('schedule')))).toMatchObject({ status: 'closed', basis: 'scheduled to run' });
    expect(find('unkai', parse(withState('survey')))).toMatchObject({ status: 'closed', basis: 'weather being checked' });
    expect(find('unkai', parse(withState('tempstop')))).toMatchObject({ status: 'closed', basis: 'temporarily stopped' });
    expect(find('c01', parse(withState('stopped')))).toMatchObject({ status: 'closed' });
    const other = parse(withState('new'));
    expect([find('unkai', other)?.status, find('c01', other)?.status]).toEqual(['unknown', 'unknown']);
  });

  it('takes the time of each map by itself', () => {
    const old = withState('running').replace('2026.12.29 03:48', '2026.12.28 16:10');
    expect(find('unkai', parse(old))).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('c02', parse(old))?.basis).toBeUndefined();
  });

  it('gives the later of the two times, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T03:56:00');
    expect(() => parse('<html></html>')).toThrow('tomamu: lifts');
  });
});
