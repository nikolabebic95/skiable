import { describe, expect, it } from 'vitest';
import { derivedHours, hoursLookup, hoursOn, parseDate, parseDatedHours, parseTime, parseTimeRange, validateHoursConfig, widest } from './hours.ts';

describe('parseDatedHours', () => {
  it('reads a date band, borrowing the end date year (or the one before) for a start date without one', () => {
    expect(parseDatedHours('4 Dec 2026 – 28 Feb 2027: 9:00 am – 4:00 pm')).toEqual({ opens: '09:00', closes: '16:00', from: '2026-12-04', to: '2027-02-28' });
    expect(parseDatedHours('1 Mar – 4 Apr 2027: 8:30 am – 4:00 pm')).toMatchObject({ from: '2027-03-01', to: '2027-04-04' });
    expect(parseDatedHours('20 Dec – 6 Jan 2027: 9:00 – 16:00')).toMatchObject({ from: '2026-12-20', to: '2027-01-06' });
  });

  it('reads a single day and ignores lines without dated hours', () => {
    expect(parseDatedHours('Lift operations on 24 Dec 2026: 9:00 am – 3:00 pm')).toEqual({ opens: '09:00', closes: '15:00', from: '2026-12-24', to: '2026-12-24' });
    expect(parseDatedHours('OPERATING HOURS')).toBeUndefined();
    expect(parseDatedHours('Millennium-Express:')).toBeUndefined();
  });
});

describe('hoursLookup', () => {
  const h = (closes: string) => ({ opens: '08:00', closes });
  const lookup = hoursLookup([
    ['Kanzelbahn I Annenheim', h('16:30')],
    ['Kanzelbahn II', h('16:00')],
    ['Wörthersee 6er-Family-Jet', h('16:10')],
  ]);

  it('matches names that differ by a lift letter, a village suffix or hyphens', () => {
    expect(lookup('A Kanzelbahn I')?.closes).toBe('16:30');
    expect(lookup('B 10er Kanzelbahn II')?.closes).toBe('16:00');
    expect(lookup('Wörthersee 6er Family Jet')?.closes).toBe('16:10');
  });

  it('does not confuse similar names', () => {
    expect(lookup('Wörthersee 4er-Freeride-Jet')).toBeUndefined();
    expect(lookup('Kanzelbahn Gallery Xpress')).toBeUndefined();
  });
});

describe('parseTimeRange', () => {
  it.each([
    ['08:30 - 16:00', '08:30', '16:00'],
    ['Žičare 09:00–16:00', '09:00', '16:00'],
    ['9:00 am – 4:00 pm', '09:00', '16:00'],
    ['planned: 11 December 2026 - 29 March 2027 8.30 am - 5.00 pm', '08:30', '17:00'],
    ['Operating hours winter: 08.30 am - 04.15 pm, early bird skiing at 8.00 am', '08:30', '16:15'],
    ['09:00 do 15:30', '09:00', '15:30'],
    ['7:55-16:30 Uhr', '07:55', '16:30'],
    ['08.40 - 16.20 UHR', '08:40', '16:20'],
    ['08:15 am - 04:45 pm', '08:15', '16:45'],
  ])('%s', (s, opens, closes) => {
    expect(parseTimeRange(s)).toEqual({ opens, closes });
  });

  it('ignores dates, centimetres and backwards ranges', () => {
    expect(parseTimeRange('04.12.2026 - 04.04.2027')).toBeUndefined();
    expect(parseTimeRange('Snijeg: 10 cm')).toBeUndefined();
    expect(parseTimeRange('16:00 - 09:00')).toBeUndefined();
    expect(parseTimeRange('')).toBeUndefined();
  });
});

describe('parseTime', () => {
  it('reads 12 h and 24 h times', () => {
    expect(parseTime('last ascent 3:30 p.m.')).toBe('15:30');
    expect(parseTime('12:15 am')).toBe('00:15');
    expect(parseTime('ab 16:00')).toBe('16:00');
    expect(parseTime('none')).toBeUndefined();
  });
});

describe('parseDate', () => {
  it('reads day-month-year in several spellings', () => {
    expect(parseDate('4 Dec 2026')).toBe('2026-12-04');
    expect(parseDate('11 December 2026')).toBe('2026-12-11');
    expect(parseDate('04.12.2026')).toBe('2026-12-04');
    expect(parseDate('1 Mar', 2027)).toBe('2027-03-01');
    expect(parseDate('1 Mar')).toBeUndefined();
  });
});

describe('hours helpers', () => {
  it('widest takes earliest opening and latest closing', () => {
    expect(widest([{ opens: '08:30', closes: '16:00' }, undefined, { opens: '09:00', closes: '16:40' }])).toEqual({ opens: '08:30', closes: '16:40' });
    expect(widest([])).toBeUndefined();
  });

  it('hoursOn picks the periods covering the day, per sector', () => {
    const periods = [
      { from: '2026-12-04', to: '2027-02-28', opens: '09:00', closes: '16:00' },
      { from: '2027-03-01', to: '2027-04-04', opens: '08:30', closes: '16:00' },
      { opens: '08:40', closes: '16:20', sector: 'Glacier' },
    ];
    expect(hoursOn(periods, '2027-01-10')).toEqual([{ opens: '09:00', closes: '16:00' }, { opens: '08:40', closes: '16:20', sector: 'Glacier' }]);
    expect(hoursOn(periods, '2027-03-01')[0]).toEqual({ opens: '08:30', closes: '16:00' });
    expect(hoursOn(periods.slice(0, 2), '2027-05-01')).toEqual([]);
  });

  it('derivedHours prefers lifts', () => {
    expect(
      derivedHours([
        { kind: 'run', source_name: 'a', status: 'open', hours: { opens: '07:00', closes: '18:00' } },
        { kind: 'lift', source_name: 'b', status: 'open', hours: { opens: '08:30', closes: '16:00' } },
        { kind: 'lift', source_name: 'c', status: 'open' },
      ]),
    ).toEqual({ opens: '08:30', closes: '16:00' });
  });

  it('validateHoursConfig normalises YAML dates and rejects bad times', () => {
    const ok = validateHoursConfig({ source: { name: 'x', url: 'https://x' }, periods: [{ from: new Date('2026-12-01') as never, opens: '09:00', closes: '16:00' }] }, 't');
    expect(ok.periods[0].from).toBe('2026-12-01');
    expect(() => validateHoursConfig({ source: { name: 'x', url: 'https://x' }, periods: [{ opens: '9', closes: '16:00' }] }, 't')).toThrow(/HH:MM/);
    expect(() => validateHoursConfig({ source: { name: 'x', url: 'https://x' }, periods: [] }, 't')).toThrow(/periods/);
  });
});
