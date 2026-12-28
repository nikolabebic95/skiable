import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('vassfjellet');
const config = loadResortConfig('vassfjellet');
const today = '2026-12-28';
const withHeader = (text: string) => ({ official: raw.official.replace('Åpent i dag: 09-17', text) });
const parse = (from = raw) => adapter.parse(from, config, undefined, today);
const hours = (text: string) => adapter.hours!(withHeader(text), config, today).map((h) => `${h.opens}-${h.closes}`);

describe('vassfjellet adapter', () => {
  it('reads every lift and run with its state', () => {
    const open = (kind: string) => parse().filter((i) => i.kind === kind && i.status === 'open').map((i) => i.source_name);
    expect(parse().filter((i) => i.kind === 'lift')).toHaveLength(8);
    expect(parse().filter((i) => i.kind === 'run')).toHaveLength(12);
    expect(open('lift')).toEqual(['Midt-expressen', 'Parkheisen', 'Barneheisen', 'Barnebåndet', 'Transportbåndet']);
    expect(open('run')).toEqual(['Familieløypa', 'Nordløypa', 'Vassaparken', 'Leklia', 'Vasseland']);
  });

  it('reads the hours of the day', () => {
    expect(hours('Åpent i dag: 09-17')).toEqual(['09:00-17:00']);
    expect(hours('Åpent i dag: 9.30 – 16')).toEqual(['09:30-16:00']);
  });

  it('closes everything when the menu says closed, and knows nothing when it says something else', () => {
    expect(new Set(parse(withHeader('Stengt i dag')).map((i) => i.status))).toEqual(new Set(['closed']));
    expect(new Set(parse(withHeader('')).map((i) => i.status))).toEqual(new Set(['unknown']));
    expect(hours('Stengt i dag')).toEqual([]);
  });

  it('fails when the lists are gone', () => {
    expect(() => parse({ official: '<div class="open-status">Åpent i dag: 09-17</div>' })).toThrow('no lifts');
  });
});
