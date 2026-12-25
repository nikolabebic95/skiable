import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('mtbaker');
const raw = loadFixtures('mtbaker');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('mtbaker adapter', () => {
  it('reads the plan for the day: 8 of 10 lifts, without the terrain park', () => {
    expect([count('lift', 'open'), count('lift')]).toEqual([8, 10]);
    expect(find('Chair 1')).toMatchObject({ status: 'open', basis: "the resort's plan for December 25", hours: { opens: '09:00', closes: '14:45' } });
    expect(find('Chair 7')).toMatchObject({ status: 'closed' });
    expect(find('Heather Meadows handle tow')).toMatchObject({ status: 'open' });
    expect(find('White Salmon handle tow')).toMatchObject({ status: 'closed' });
  });

  it("lets a plan age from the end of its day, and keeps its hours to that day", () => {
    expect(adapter.updatedAt!(raw, config)).toEqual(new Date('2026-12-26T06:59:00Z'));
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:00', closes: '15:30', from: '2026-12-25', to: '2026-12-25' }]);
  });

  it('refuses a page without a date or without lifts', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('mtbaker: unexpected date');
    expect(() => adapter.parse({ official: raw.official.replaceAll('table-lifts', 'x') }, config)).toThrow('mtbaker: no lifts');
  });
});
