import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('fernie');
const raw = loadFixtures('fernie');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const item = (name: string) => items.find((i) => i.source_name === name);

describe('fernie adapter', () => {
  it('reads all lifts and terrain, but not the parks or the cross-country trails', () => {
    expect(runs).toHaveLength(32);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(25);
    expect(lifts).toHaveLength(10);
    expect(lifts.filter((l) => l.status !== 'open').map((l) => l.source_name)).toEqual(['POLAR PEAK CHAIR']);
  });

  it('gives every lift its hours', () => {
    expect(lifts.every((l) => l.hours?.opens === '09:30' && l.hours.closes === '16:30')).toBe(true);
  });

  it('reads the names as the page shows them', () => {
    expect(item("BOOMERANG / LINDA'S")).toMatchObject({ status: 'open', sector: 'Lizard Bowl' });
    expect(item('DIAMOND BACK (from Summer RD.)')).toMatchObject({ status: 'open' });
    expect(item('THE SADDLES')).toMatchObject({ status: 'closed', basis: 'on standby' });
  });

  it('dates the report', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T10:21:00');
  });
});
