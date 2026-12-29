import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('messila');
const config = loadResortConfig('messila');

describe('messila adapter', () => {
  it('reads the slopes, and gives one with an unknown state no status', () => {
    const items = adapter.parse({ rinteet: raw.rinteet.replace('<td>Laaso</td><td>Suljettu</td>', '<td>Laaso</td><td>?</td>') }, config);
    const names = (status: string) => items.filter((i) => i.status === status).map((i) => i.source_name);
    expect(names('open')).toEqual(['Pikkukylä, pulkkamäki ja Pikku Parkki', 'Kartano', 'Playground', 'Karhu I']);
    expect(names('unknown')).toEqual(['Laaso']);
    expect(names('closed')).toHaveLength(7);
  });

  it("reads today's hours only", () => {
    expect(adapter.hours!(raw, config, '2026-12-31')).toEqual([{ from: '2026-12-31', to: '2026-12-31', opens: '10:00', closes: '18:00' }]);
    expect(adapter.hours!(raw, config, '2027-01-04')).toMatchObject([{ opens: '12:00', closes: '20:00' }]);
    expect(adapter.hours!(raw, config, '2027-02-01')).toEqual([]);
  });
});
