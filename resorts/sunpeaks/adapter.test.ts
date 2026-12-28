import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sunpeaks');
const raw = loadFixtures('sunpeaks');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);
const parse = (from: string, to: string) => adapter.parse({ official: raw.official.replaceAll(from, to) }, config);

describe('sunpeaks adapter', () => {
  it('reads every lift and trail, counting a groomed trail as open', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([8, 5]);
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([124, 33]);
    expect(find('5 Mile Lower')).toEqual({ kind: 'run', source_name: '5 Mile Lower', status: 'open', basis: 'groomed', raw_status: 'icon-tick groomed', sector: 'Tod Mountain' });
    expect(find('Burfield Outrun')).toMatchObject({ status: 'open', raw_status: 'icon-open' });
    expect(find('Home Instead')).toMatchObject({ status: 'closed', sector: 'Sundance' });
  });

  it('takes the earlier hours only once their date has come', () => {
    const on = (day: string) => find('Burfield Chairlift', parse('Report: December 28', `Report: ${day}`))?.hours;
    expect(on('December 28')).toEqual({ opens: '09:30', closes: '16:00' });
    expect(on('January 31')).toEqual({ opens: '09:30', closes: '16:00' });
    expect(on('February 1')).toEqual({ opens: '09:00', closes: '16:00' });
    expect(on('')).toBeUndefined();
  });

  it('leaves a state it does not know unknown', () => {
    expect(find('Orient Chairlift', parse('"icon-open"', '"icon-hold"'))).toMatchObject({ status: 'unknown', raw_status: 'icon-hold' });
  });

  it('refuses a page without the lifts and trails', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('sunpeaks: parsed 0 lifts');
  });
});
