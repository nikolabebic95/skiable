import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import type { ResortConfig, SourceItem } from '../../scripts/lib/types.ts';

const json = readFileSync(new URL('./fixtures/official.json', import.meta.url), 'utf8');
const config = {} as ResortConfig;
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(json);
const get = (name: string) => items.find((i) => i.source_name === name);
const count = (kind: SourceItem['kind'], status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('Jackson Hole adapter', () => {
  it('reads every lift and trail, without the terrain parks', () => {
    expect([count('lift', 'open'), count('lift')]).toEqual([13, 13]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([127, 23, 151]);
    expect(items.some((i) => /park/i.test(i.source_name))).toBe(false);
    expect(get("Corbet's Couloir")).toEqual({ kind: 'run', source_name: "Corbet's Couloir", status: 'closed', raw_status: 'CLOSED' });
    expect(get('Fremont')).toMatchObject({ status: 'open', raw_status: 'OPEN: Hike to terrain only' });
  });

  it('leaves a trail without a state, or with one it does not know, as unknown', () => {
    expect(get('Yeti or Not')?.status).toBe('unknown');
    const lift = (state: string) => parse(json.replace('"name":"Aerial Tram","openingStatus":"OPEN"', `"name":"Aerial Tram","openingStatus":"${state}"`)).find((i) => i.source_name === 'Aerial Tram');
    expect(lift('SOMETHING')?.status).toBe('unknown');
    expect(lift('FORECAST')).toMatchObject({ status: 'unknown', basis: 'expected, but not reported open yet' });
    expect(lift('HOLD')).toMatchObject({ status: 'closed', basis: 'on hold' });
  });

  it('is as old as the feed says', () => {
    expect(adapter.updatedAt!({ official: json }, config).toISOString()).toBe('2026-12-28T17:02:02.000Z');
    expect(() => adapter.updatedAt!({ official: '{}' }, config)).toThrow(/unexpected respTimestamp/);
  });

  it('refuses a missing or empty feed', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing "official"/);
    expect(() => parse('{}')).toThrow(/no lifts/);
  });
});
