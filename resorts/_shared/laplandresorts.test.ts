import { describe, expect, it } from 'vitest';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { laplandResortsAdapter } from './laplandresorts.ts';

const config = loadResortConfig('bjorkliden');
const adapter = laplandResortsAdapter('2026-12-11');
const REPORTED = '2026-12-27T08:31:13Z'; // a Sunday
const lifts = [
  {
    name: 'A',
    status: 'open',
    reasons: [],
    open_hours: [
      { day: 1, open: '09:00', close: '14:00', evening_open: null, evening_close: null },
      { day: 7, open: '10:00', close: '15:00', evening_open: '18:00', evening_close: '20:00' },
    ],
  },
  { name: 'B', status: 'closed', reasons: ['weather'] },
];
const pistes = [
  { name: 'C', status: 'not_prepared' },
  { name: 'D', status: 'something new' },
];
const offpiste = [{ name: 'E', status: null }];

function feed({ storm = false, pistesReported = REPORTED, items = { lifts, pistes, offpiste } } = {}) {
  const section = (reported_at: string | null, list: object[]) => ({ reported_at, items: list });
  return {
    laplandresorts: JSON.stringify({
      storm_closure: { active: storm },
      sections: { lifts: section(REPORTED, items.lifts), pistes: section(pistesReported, items.pistes), offpiste: section(null, items.offpiste) },
    }),
  };
}
const parse = (day: string, options = {}) => Object.fromEntries(adapter.parse(feed(options), config, undefined, day).map((i) => [i.source_name, i]));

describe('Lapland Resorts adapter', () => {
  it("reads today's report, with today's hours", () => {
    const items = parse('2026-12-27');
    expect(items.A).toMatchObject({ status: 'open', hours: { opens: '10:00', closes: '15:00', note: 'also 18:00–20:00' } });
    expect(items.B).toMatchObject({ status: 'closed', basis: 'closed because of the weather' });
    expect(items.C).toMatchObject({ status: 'open', basis: 'not prepared' });
    expect(items.D).toMatchObject({ status: 'unknown', raw_status: 'something new' });
    expect(items.E).toMatchObject({ status: 'unknown', sector: 'Off-piste' });
  });

  it('has nothing open while a storm keeps the resort closed', () => {
    const items = Object.values(parse('2026-12-27', { storm: true }));
    expect(items.filter((i) => i.status === 'open')).toEqual([]);
  });

  it('dates the data by the older report', () => {
    expect(adapter.sourceChangedAt(feed({ pistesReported: '2026-12-26T09:00:00Z' }), config)).toBe('2026-12-26T09:00:00Z');
  });

  it('fails loudly when a list is missing or has no known state', () => {
    expect(() => adapter.parse({}, config, undefined, '2026-12-27')).toThrow(/missing/);
    expect(() => parse('2026-12-27', { items: { lifts: [], pistes, offpiste } })).toThrow(/no lifts/);
    expect(() => parse('2026-12-27', { items: { lifts, pistes: [pistes[1]], offpiste } })).toThrow(/known state/);
  });
});
