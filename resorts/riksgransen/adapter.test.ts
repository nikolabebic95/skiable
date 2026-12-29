import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import adapter from './adapter.ts';

const config = loadResortConfig('riksgransen');
const raw = loadFixtures('riksgransen');
const parse = (day: string) => adapter.parse(raw, config, undefined, day);

describe('riksgransen adapter', () => {
  it("shows everything as closed before the season, not June's open lift", () => {
    const items = parse('2026-12-28');
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(6);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(27);
    expect(items.some((i) => i.raw_status === 'open')).toBe(true);
    for (const i of items) expect(i).toMatchObject({ status: 'closed', basis: 'the season starts on 2027-02-18' });
  });

  it("has no states from the first day of the season until there's a new report", () => {
    for (const i of parse('2027-02-18')) expect(i).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-06-19' });
  });
});
