import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('winterpark');
const raw = loadFixtures('winterpark');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('winterpark adapter', () => {
  it("agrees with the report's own totals: 76 open trails and 20 of 24 lifts", () => {
    expect(count('run', 'open')).toBe(76);
    // The report counts the 3 lifts open for ski school only, but not Wild Spur's mid-station or the Cirque Sled.
    const school = items.filter((i) => i.kind === 'lift' && i.basis === 'open for ski school only');
    expect(school.map((i) => [i.source_name, i.status])).toEqual([['Comet', 'closed'], ['Meteor', 'closed'], ['Spirit', 'closed']]);
    expect([count('lift', 'open') + school.length, count('lift')]).toEqual([20 + 1, 24 + 2]);
  });

  it("doesn't take the runs' hours from the village cabriolet", () => {
    expect(find('Cabriolet')!.hours).toEqual({ opens: '07:30', closes: '17:30' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00', from: '2026-12-25', to: '2026-12-25' }]);
  });
});
