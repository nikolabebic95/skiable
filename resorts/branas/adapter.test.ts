import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import adapter from './adapter.ts';

const config = loadResortConfig('branas');
const raw = loadFixtures('branas');
const items = adapter.parse(raw, config);
const find = (name: string) => items.find((i) => i.source_name === name);
const count = (kind: string) => {
  const list = items.filter((i) => i.kind === kind);
  return [list.filter((i) => i.status === 'open').length, list.length];
};

// The page of the evening of 2026-12-28.
describe('branas adapter', () => {
  it("counts the lifts and the numbered runs as the page's own totals do", () => {
    expect(count('lift')).toEqual([26, 33]);
    const runs = items.filter((i) => i.kind === 'run' && Number(i.source_id) <= 35);
    expect([runs.filter((i) => i.status === 'open').length, runs.length]).toEqual([31, 35]);
  });

  it('says when only the lower part of a run is open', () => {
    expect(find('Mattesgapet')).toEqual({
      kind: 'run',
      source_name: 'Mattesgapet',
      source_id: '16',
      status: 'open',
      basis: 'only the lower part is open',
      raw_status: 'Öppen: 09:00–15:30',
      hours: { opens: '09:00', closes: '15:30' },
    });
  });

  it('shows runs with a forecast and lifts with a fault as closed', () => {
    const forecast = items.find((i) => i.raw_status!.startsWith('Prognos'));
    expect(forecast).toMatchObject({ status: 'closed', basis: expect.stringMatching(/^expected to open \d+ jan/) });
    const fault = items.find((i) => i.raw_status === 'Tekniskt fel');
    expect(fault).toMatchObject({ status: 'closed', basis: 'technical fault' });
  });

  it('shows a lift that opens shortly as closed', () => {
    const row = '<tr data-openess="5"><td><span class="bold-text">J. Stora Knappen</span></td><td>Knapplift</td><td> Öppnar inom kort </td></tr>';
    const official = raw.official.replace(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*J\. Stora Knappen[\s\S]*?<\/tr>/, row);
    const lift = adapter.parse({ official }, config).find((i) => i.source_name === 'J. Stora Knappen');
    expect(lift).toMatchObject({ status: 'closed', basis: 'opens shortly', raw_status: 'Öppnar inom kort' });
  });

  it('does not guess a state it does not know', () => {
    const changed = { official: raw.official.replace('data-openess="1"', 'data-openess="4"') };
    expect(adapter.parse(changed, config).filter((i) => i.status === 'unknown')).toHaveLength(1);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/branas/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
