import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { ItemStatus } from '../../scripts/lib/types.ts';

const config = loadResortConfig('graechen');
const raw = loadFixtures('graechen');
const items = adapter.parse(raw, config);
const names = (kind: string, status: ItemStatus) => items.filter((i) => i.kind === kind && i.status === status).map((i) => (i.source_id ? `${i.source_id} ${i.source_name}` : i.source_name));

describe('graechen adapter', () => {
  it('reads the lifts and runs, and leaves the parks and restaurants out', () => {
    expect(names('lift', 'open')).toEqual(['A Grächen-Hannigalp', 'D Paradiesli', 'E Furggen 1', 'F Furggen 2', 'G1 Härdera 1', 'G2 Härdera 2', 'M Stafel-Seetalhorn']);
    expect(names('run', 'open')).toHaveLength(8);
    expect(names('run', 'closed')).toEqual(['3 Hannigalp-Grächen', '5 Paradiesli-Bärgji', '17 Seetalhorn-Durlochhorn-Plattja']);
    expect(items).toHaveLength(21);
  });

  it('gives the two lifts lettered C no letter, as it would not tell them apart', () => {
    expect(names('lift', 'closed')).toEqual(['Bärgji 1 Sektion', 'Bärgji 2 Sektion', 'O Plattja']);
  });

  it('counts a run in preparation as closed', () => {
    const page = { official: raw.official.replace('>Geöffnet<', '>In Vorbereitung<') };
    expect(adapter.parse(page, config)[0]).toMatchObject({ status: 'closed', raw_status: 'In Vorbereitung' });
  });

  it('reads the update time, and the hours with the year of the season', () => {
    expect(adapter.updatedAt!(raw, config).toISOString()).toBe('2026-12-28T21:31:15.000Z');
    expect(adapter.hours!(raw, config)).toEqual([
      { opens: '08:30', closes: '16:30', from: '2026-12-12', to: '2027-01-29' },
      { opens: '08:30', closes: '17:00', from: '2027-01-30', to: '2027-04-04' },
    ]);
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow();
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
