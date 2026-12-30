import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig, resortIds } from '../../scripts/lib/resorts.ts';
import { FNUGG_URL, fnuggAdapter } from './fnugg.ts';

const config = loadResortConfig('kvitfjell');
const list = (...names: string[]) => ({ list: names.map((name) => ({ name, status: '1' })) });
const MONDAY = '2026-12-28';
const open = {
  id: 7,
  resort_open: true,
  resort_open_override: true,
  resort_opening_date: '2026-11-13T00:00:00Z',
  resort_closing_date: '2027-04-18T00:00:00Z',
  opening_hours: {
    monday: { from: '09:30', to: '15:30', closed: false },
    tuesday: { from: '09:30', to: '15:30', closed: true },
    exception_days: [
      { date: '2027-01-04T00:00:00.000000Z', from: '10:00', to: '13:00', closed: false },
      { date: '2027-01-11T00:00:00.000000Z', from: null, to: null, closed: true },
    ],
  },
  lifts: { list: [{ name: 'A. Up', status: '1' }] },
  slopes: { list: [{ name: '1. Down', status: '0' }] },
};
const raw = (resort: object) => ({ fnugg: JSON.stringify({ hits: { hits: [{ _source: { id: 8, name: 'Another' } }, { _source: resort }] } }) });
const parse = (change: object = {}, today = MONDAY) => fnuggAdapter(7).parse(raw({ ...open, ...change }), config, undefined, today);
const states = (change: object = {}, today = MONDAY) => parse(change, today).map((i) => i.status);
const hours = (change: object = {}, today = MONDAY) => fnuggAdapter(7).hours(raw({ ...open, ...change }), config, today).map((h) => `${h.opens}-${h.closes}`);

describe('the Fnugg response all Norwegian resorts share', () => {
  it('is one request, credited to fnugg.no', () => {
    const sources = resortIds([]).flatMap((id) => loadResortConfig(id).status_sources.filter((s) => s.key === 'fnugg'));
    expect(sources.length).toBeGreaterThan(1);
    expect(new Set(sources.map((s) => s.url))).toEqual(new Set([FNUGG_URL]));
    expect(new Set(sources.map((s) => s.name))).toEqual(new Set(['fnugg.no']));
    expect(new Set(sources.map((s) => s.page_url)).size).toBe(sources.length);
  });

  it('gives a resort only its own items', () => {
    expect(fnuggAdapter(4).parse(loadFixtures('geilo'), config, undefined, MONDAY)).toHaveLength(66);
  });
});

describe('Fnugg names', () => {
  const names = (kind: 'lift' | 'run', ...given: string[]) =>
    parse(kind === 'lift' ? { lifts: list(...given) } : { slopes: list(...given) })
      .filter((i) => i.kind === kind)
      .map((i) => [i.source_id, i.source_name]);

  it('takes the number of a run as its id', () => {
    expect(names('run', '1a. Øvre', '13a.Minicross', '11-Ølkorken', '14 - Turisten', '2  Barnebakken', 'Bakke 3 Skeibakken', 'Nr 4 Turisten 3000 m.', 'Bakke 21ern', 'Parken')).toEqual([
      ['1a', 'Øvre'],
      ['13a', 'Minicross'],
      ['11', 'Ølkorken'],
      ['14', 'Turisten'],
      ['2', 'Barnebakken'],
      ['3', 'Skeibakken'],
      ['4', 'Turisten 3000 m.'],
      [undefined, 'Bakke 21ern'],
      [undefined, 'Parken'],
    ]);
  });

  it('takes the letter or number of a lift as its id, but not the kind of lift', () => {
    expect(names('lift', 'A. Ekspressen', 'F1. Første', 'R-Toppheisen', '2 - Andre', 'T-krok', '3-seters stolheis')).toEqual([
      ['A', 'Ekspressen'],
      ['F1', 'Første'],
      ['R', 'Toppheisen'],
      ['2', 'Andre'],
      [undefined, 'T-krok'],
      [undefined, '3-seters stolheis'],
    ]);
  });

  it('gives no id to items that share one', () => {
    expect(names('lift', 'G-Slaattaheisen', 'G-Barneheisen')).toEqual([
      [undefined, 'Slaattaheisen'],
      [undefined, 'Barneheisen'],
    ]);
  });
});

describe('Fnugg states', () => {
  it('uses the state of each item while the resort is open', () => {
    expect(states()).toEqual(['open', 'closed']);
  });

  it('closes everything when the resort is marked as closed', () => {
    expect(states({ resort_open: false, resort_open_override: false })).toEqual(['closed', 'closed']);
  });

  it('closes everything before the season', () => {
    const before = { resort_open: false, resort_opening_date: '2027-01-02T00:00:00Z' };
    expect(states(before)).toEqual(['closed', 'closed']);
    expect(hours(before)).toEqual([]);
  });

  it("can't tell when the season dates are over", () => {
    expect(states({ resort_open: false, resort_opening_date: '2025-11-13T00:00:00Z', resort_closing_date: '2026-04-18T00:00:00Z' })).toEqual(['unknown', 'unknown']);
  });

  it("can't tell when only the start of the season was updated, whatever the switch says", () => {
    const half = { resort_open: false, resort_closing_date: '2026-04-18T00:00:00Z' };
    expect(states(half)).toEqual(['unknown', 'unknown']);
    expect(states({ ...half, resort_open_override: false })).toEqual(['unknown', 'unknown']);
    expect(states({ ...half, resort_opening_date: '2027-01-02T00:00:00Z' })).toEqual(['closed', 'closed']);
  });

  it('uses the states when the season dates were never filled in', () => {
    expect(states({ resort_open: false, resort_opening_date: '2050-01-01T00:00:00Z', resort_closing_date: '2050-01-01T00:00:00Z' })).toEqual(['open', 'closed']);
  });

  it('closes everything on a closed weekday or exception day', () => {
    expect(states({}, '2026-12-29')).toEqual(['closed', 'closed']);
    expect(states({}, '2027-01-11')).toEqual(['closed', 'closed']);
    expect(hours({}, '2027-01-11')).toEqual([]);
  });

  it('reads the hours of the day, and an exception day before its weekday', () => {
    expect(hours()).toEqual(['09:30-15:30']);
    expect(hours({}, '2027-01-04')).toEqual(['10:00-13:00']);
    expect(hours({ opening_hours: { monday: { from: '09:30', to: '', closed: false } } })).toEqual([]);
  });
});

describe('a resort whose "closed" is doubtful', () => {
  const doubtful = (change: object, today = MONDAY) =>
    fnuggAdapter(7, { doubtClosed: true }).parse(raw({ ...open, ...change }), config, undefined, today).map((i) => i.status);
  const off = { resort_open: false, resort_open_override: false };
  const UNKNOWN = ['unknown', 'unknown'];
  const CLOSED = ['closed', 'closed'];

  it('is unknown when the switch or the weekday says closed but a lift is open', () => {
    expect(doubtful(off)).toEqual(UNKNOWN);
    expect(doubtful({}, '2026-12-29')).toEqual(UNKNOWN);
    expect(fnuggAdapter(7, { doubtClosed: true }).hours(raw({ ...open, ...off }), config, MONDAY)).toEqual([]);
  });

  it('is closed when no lift is open, on an exception day, and outside the season', () => {
    const lifts = { list: [{ name: 'A. Up', status: '0' }] };
    expect(doubtful({ ...off, lifts })).toEqual(CLOSED);
    expect(doubtful({ lifts }, '2026-12-29')).toEqual(CLOSED);
    expect(doubtful({}, '2027-01-11')).toEqual(CLOSED);
    expect(doubtful(off, '2027-01-11')).toEqual(CLOSED);
    expect(doubtful(off, '2026-11-01')).toEqual(CLOSED);
  });

  it('is live otherwise', () => {
    expect(doubtful({})).toEqual(['open', 'closed']);
  });
});

describe('items that look alike on the map', () => {
  const alike = (...given: string[]) => {
    const lifts = { list: [{ name: '1 - Up', status: '1' }, { name: '2 - Left', status: given[0] }, { name: 'Right', status: given[1] }] };
    return fnuggAdapter(7, { alike: [['lift:2', 'lift:Right']] }).parse(raw({ ...open, lifts }), config, undefined, MONDAY).map((i) => i.status);
  };

  it('are unknown while their states differ, and keep a state they share', () => {
    expect(alike('1', '0')).toEqual(['open', 'unknown', 'unknown', 'closed']);
    expect(alike('0', '0')).toEqual(['open', 'closed', 'closed', 'closed']);
  });
});

describe('a Fnugg response that lost its data', () => {
  it('fails instead of showing nothing', () => {
    expect(() => fnuggAdapter(9).parse(raw(open), config, undefined, MONDAY)).toThrow('no resort 9');
    expect(() => parse({ slopes: { list: [] } })).toThrow('no runs');
    expect(() => parse({ lifts: { list: [{ name: 'A. Up', status: '' }] } })).toThrow('no lifts');
  });
});
