import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('rusutsu');
const raw = loadFixtures('rusutsu');
const parse = (official: string, today = '2026-12-28') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (id: string, from = items) => from.find((i) => i.source_id === id);
/** The feed with another state for the lifts on standby. */
const withState = (state: string) => raw.official.replaceAll('運行待ち', state);

describe('rusutsu adapter', () => {
  it('reads the lifts and trails under their English names', () => {
    expect([count('lift', 'closed'), count('lift')]).toEqual([18, 18]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([43, 13, 56]);
    expect(find('eg1')).toMatchObject({ kind: 'lift', source_name: 'East No.1 Gondola', basis: 'on standby', hours: { opens: '08:50', closes: '16:30' } });
    expect(find('wg')).not.toHaveProperty('hours');
    expect(find('em-etl')).toMatchObject({ kind: 'run', source_name: 'East Tignes - Lower Zone', status: 'open', basis: 'partly open', sector: 'East Mountain' });
    expect(find('p-emp')).toBeUndefined();
  });

  it("knows the site's other states, and doesn't guess at a new one", () => {
    expect(find('eg1', parse(withState('運転中')))).toMatchObject({ status: 'open' });
    expect(find('eg1', parse(withState('減速運転')))).toMatchObject({ status: 'open', basis: 'running slowly' });
    expect(find('eg1', parse(withState('待機調査中')))).toMatchObject({ status: 'closed', basis: 'temporarily suspended' });
    expect(find('eg1', parse(withState('新')))).toMatchObject({ status: 'unknown', raw_status: '新' });
  });

  it('counts days in Japan, where yesterday evening was still 28 December', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T10:46:50.000Z');
    // 00:30 on 29 December in Japan, 15:30 on the 28th in UTC.
    const afterMidnight = withState('運転中').replace('1798454810', String(Date.UTC(2026, 11, 28, 15, 30) / 1000));
    expect(find('eg1', parse(afterMidnight, '2026-12-29'))).toMatchObject({ status: 'open' });
    const old = parse(withState('運転中'), '2026-12-29');
    expect(find('eg1', old)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('wm-fm', old)).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
  });

  it('refuses a feed without lifts', () => {
    expect(() => parse(JSON.stringify({ ...JSON.parse(raw.official), lift: [] }))).toThrow('rusutsu: lifts');
  });
});
