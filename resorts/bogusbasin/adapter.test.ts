import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import type { ResortConfig, SourceItem } from '../../scripts/lib/types.ts';

const html = readFileSync(new URL('./fixtures/official.html', import.meta.url), 'utf8');
const config = {} as ResortConfig;
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(html);
const get = (kind: SourceItem['kind'], name: string) => items.find((i) => i.kind === kind && i.source_name === name);
const count = (kind: SourceItem['kind'], status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('Bogus Basin adapter', () => {
  it("agrees with the page's own totals, which leave out the terrain parks: 27/93 trails and 5/10 lifts open", () => {
    const trails = items.filter((i) => i.kind === 'run' && !i.source_name.endsWith('Terrain Park'));
    expect([trails.filter((i) => i.status === 'open').length, trails.length]).toEqual([27, 93]);
    expect([count('lift', 'open'), count('lift')]).toEqual([5, 10]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('lists each terrain park once, and no uphill routes', () => {
    expect(items.filter((i) => i.source_name.endsWith('Terrain Park')).map((i) => i.source_name).sort()).toEqual([
      'Explorer Terrain Park', 'Lower Shaker Terrain Park', 'Middle Shaker Ridge Terrain Park', 'Playground Terrain Park', 'Upper Shaker Ridge Terrain Park',
    ]);
    expect(items.some((i) => /uphill/i.test(i.source_name))).toBe(false);
  });

  it('lists a trail served by two lifts once', () => {
    expect(items.filter((i) => i.source_name === 'Sunset')).toEqual([
      { kind: 'run', source_name: 'Sunset', status: 'open', raw_status: 'OPEN', sector: 'Deer Point Express' },
    ]);
  });

  it('leaves a state it does not know as unknown', () => {
    const states = parse(html.replaceAll('OPEN', 'HOLD')).map((i) => i.status);
    expect(states).toContain('unknown');
    expect(states).not.toContain('open');
  });

  it('reads the latest edit, in the year closest to the page itself', () => {
    expect(adapter.sourceChangedAt!({ official: html }, config)).toBe('2026-12-25T06:06:00');
    const january = html.replace(/Dec\. 25th/g, 'Jan. 2nd');
    expect(adapter.sourceChangedAt!({ official: january }, config)).toMatch(/^2027-01-02T/);
  });

  it('refuses a missing or empty page', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing "official"/);
    expect(() => parse('<html><body></body></html>')).toThrow(/bogusbasin: no/);
  });
});
