import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import adapter from './adapter.ts';

const config = loadResortConfig('bjorkliden');
const raw = loadFixtures('bjorkliden');
const parse = (day: string) => adapter.parse(raw, config, undefined, day);

describe('bjorkliden adapter', () => {
  const states = (day: string, kind: string, sector?: string) => {
    const of = parse(day).filter((i) => i.kind === kind && i.sector === sector);
    return ['open', 'closed', 'unknown'].map((s) => of.filter((i) => i.status === s).length);
  };

  it('uses the states on the day of the report', () => {
    expect(states('2026-12-27', 'lift')).toEqual([1, 4, 0]);
    expect(states('2026-12-27', 'run')).toEqual([1, 14, 0]);
    expect(states('2026-12-27', 'run', 'Off-piste')).toEqual([0, 3, 5]);
    expect(parse('2026-12-27').find((i) => i.source_name === 'Rakkasliften')).toMatchObject({ status: 'open', hours: { opens: '10:00', closes: '15:00' } });
  });

  it("doesn't carry an open lift or run over to the next day", () => {
    expect(states('2026-12-28', 'lift')).toEqual([0, 4, 1]);
    expect(states('2026-12-28', 'run')).toEqual([0, 14, 1]);
    const rakkas = parse('2026-12-28').find((i) => i.source_name === 'Rakkasliften');
    expect(rakkas).toMatchObject({ status: 'unknown', raw_status: 'open', basis: 'not updated since 2026-12-27' });
    expect(rakkas?.hours).toBeUndefined();
  });
});
