import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('ravnaplanina');
const raw = loadFixtures('ravnaplanina');
const parse = (change: (report: any) => void = () => {}) => {
  const report = JSON.parse(raw.conditions);
  change(report);
  return adapter.parse({ conditions: JSON.stringify(report) }, config);
};
const states = (items: ReturnType<typeof parse>) => Object.fromEntries(items.map((i) => [i.source_name, i.status]));

describe('ravnaplanina adapter', () => {
  it('reads the report of 25 Dec 2026, without the services that are not lifts', () => {
    expect(states(parse())).toEqual({
      Gondola: 'closed', // though its sightseeing rides are open
      'Ski lift': 'open',
      'Ski vrtić': 'open',
      Stjenčica: 'open',
      'Okuke A + B': 'closed',
      'Njivice A + B': 'closed',
    });
  });

  it('calls a run unknown when only one of its halves is open', () => {
    const items = parse((r) => { r.slopes[2].status = 'open'; r.slopes[2].status_label = 'Otvorena'; });
    expect(items.find((i) => i.source_name === 'Okuke A + B')).toMatchObject({ status: 'unknown', raw_status: 'A: Zatvorena, B: Otvorena' });
    expect(states(items)['Njivice A + B']).toBe('closed');
  });

  it('refuses a report the source itself calls stale, and unrecognised input', () => {
    expect(() => parse((r) => { r.stale = true; })).toThrow(/out of date/);
    expect(() => adapter.parse({ conditions: '{}' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
