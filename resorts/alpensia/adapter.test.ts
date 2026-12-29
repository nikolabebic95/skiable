import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('alpensia');
const raw = loadFixtures('alpensia');
const parse = (today = '2026-12-29', official = raw.official) => adapter.parse({ official }, config, undefined, today);
const names = (status: string, from = parse()) => from.filter((i) => i.status === status).map((i) => i.source_name);

describe('alpensia adapter', () => {
  it('shows a slope as open from its first to its last day', () => {
    expect(names('open')).toEqual(['알파', '브라보']);
    expect(names('closed')).toEqual(['찰리', '델타', '에코', '폭스트롯']);
    expect(parse()[0]).toMatchObject({ kind: 'run', basis: 'by season dates, 2026-12-12 to 2027-03-07' });
    expect([names('open', parse('2026-12-23')), names('open', parse('2027-03-07')), names('open', parse('2027-03-08'))]).toEqual([['알파'], ['알파', '브라보'], []]);
  });

  it("gives the slopes' daytime hours", () => {
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:00', closes: '17:00' }]);
  });

  it("doesn't guess when a slope has no dates, and refuses a page without the list", () => {
    expect(names('unknown', parse(undefined, raw.official.replace('"2026-12-12"', '"-"')))).toEqual(['알파']);
    expect(() => parse(undefined, '<html></html>')).toThrow('no list of slopes');
  });
});
