import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('missionridge');
const raw = loadFixtures('missionridge');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('missionridge adapter', () => {
  it('reads every lift and trail, with a groomed trail as open', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([49, 8, 57]);
    expect([count('lift', 'closed'), count('lift')]).toEqual([7, 7]); // before the late Christmas opening
    expect(find('Mimi')).toMatchObject({ status: 'open', basis: 'groomed this morning', sector: 'Chair 1' });
    expect(find('Nertz')).toMatchObject({ status: 'open', sector: 'Chair 2' });
    expect(find('Microwave')).toMatchObject({ status: 'closed', sector: 'Off-Piste Areas' });
  });

  it("takes the lifts' own update time, not the weather's", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-25T09:39:52');
  });

  it("doesn't guess at a state it doesn't know, and refuses a page without the tables", () => {
    const odd = adapter.parse({ official: raw.official.replaceAll('Closed', 'Wind hold') }, config);
    expect(odd.find((i) => i.source_name === 'Chair 1')).toMatchObject({ status: 'unknown', raw_status: 'Wind hold' });
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('missionridge: no runs');
  });
});
