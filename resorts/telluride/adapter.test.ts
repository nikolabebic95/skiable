import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('telluride');
const raw = loadFixtures('telluride');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string, kind = 'run') => items.find((i) => i.kind === kind && i.source_name === name);

describe('telluride adapter', () => {
  it('reads every trail and lift, whatever other icons a trail has', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([64, 93, 157]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([15, 2, 17]);
    expect(find('Meadows – South')).toMatchObject({ status: 'open', sector: 'Chondola' }); // groomed
    expect(find('Jackpot')).toMatchObject({ status: 'open' }); // hike-to
    expect(find('Zipper')).toMatchObject({ status: 'closed' }); // hike-to
    expect(find('Plunge Lift', 'lift')).toMatchObject({ status: 'closed' });
  });

  it("gives the ski lifts' hours as the resort's, not the gondola's", () => {
    expect(find('Free Gondola – Town to MV', 'lift')?.hours).toEqual({ opens: '06:30', closes: '23:59' });
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:00', closes: '16:00' }]);
  });

  it("counts a lift on hold as closed, doesn't guess at an unknown icon, and refuses a page without the lists", () => {
    const withIcon = (icon: string) =>
      adapter.parse({ official: raw.official.replaceAll('tsr-report-app-icon-closed', `tsr-report-app-icon-${icon}`) }, config).find((i) => i.source_name === 'Plunge Lift');
    expect(withIcon('hold')).toMatchObject({ status: 'closed', basis: 'on hold' });
    expect(withIcon('delayed')).toMatchObject({ status: 'unknown', raw_status: 'delayed' });
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('telluride: no runs');
  });
});
