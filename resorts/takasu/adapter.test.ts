import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('takasu');
const raw = loadFixtures('takasu');
const items = adapter.parse(raw, config, undefined, '2026-12-29');
const find = (name: string) => items.find((i) => i.source_name === name);
const count = (sector: string, kind: string, status?: string) => items.filter((i) => i.sector === sector && i.kind === kind && (!status || i.status === status)).length;

describe('takasu adapter', () => {
  it('reads both resorts, with the evening page of Takasu Snow Park as the plan for the next day', () => {
    expect([count('Takasu Snow Park', 'lift', 'open'), count('Takasu Snow Park', 'lift')]).toEqual([2, 4]);
    expect([count('Takasu Snow Park', 'run', 'open'), count('Takasu Snow Park', 'run')]).toEqual([6, 16]);
    expect([count('Dynaland', 'lift', 'open'), count('Dynaland', 'lift')]).toEqual([3, 5]);
    expect([count('Dynaland', 'run', 'open'), count('Dynaland', 'run')]).toEqual([7, 25]);
    expect(find('SPゴンドラ')).toMatchObject({ status: 'open', hours: { opens: '08:00', last_ascent: '15:30' } });
    expect(find('バンブーコース下部')).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(adapter.sourceChangedAt(raw)).toBe('2026-12-28T18:00:00');
  });
});
