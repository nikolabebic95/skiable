import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('hoodmeadows');
const raw = loadFixtures('hoodmeadows');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('hoodmeadows adapter', () => {
  it('reads the lifts and the downhill runs', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([8, 3]);
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([48, 10, 130]);
    expect(find('Hood River Express')).toEqual({ kind: 'lift', source_name: 'Hood River Express', status: 'open', raw_status: 'OPEN', hours: { opens: '08:30', closes: '16:00' } });
    expect(find('Daisy')).toMatchObject({ status: 'closed', basis: 'planned to open' });
    expect(find('T-Bar Hill')).toMatchObject({ status: 'open', basis: 'groomed' });
  });

  it('leaves out the gates, but not A-Zone', () => {
    expect(find('A-Zone')).toMatchObject({ kind: 'run', status: 'closed' });
    expect(items.filter((i) => i.source_name.endsWith('Gate'))).toEqual([]);
  });

  it('leaves a run nobody has set this season unknown', () => {
    expect(find('Arena East')).toMatchObject({ status: 'unknown', basis: 'not reported open or closed' });
    expect(find('Breakaway')).toMatchObject({ status: 'unknown', basis: 'groomed, but not reported open' });
    expect(find('Arena')).toMatchObject({ status: 'unknown', raw_status: 'OPEN', basis: 'not updated this season' });
    expect(find('Super Bowl')).toMatchObject({ status: 'unknown', raw_status: 'CLOSED', basis: 'not updated this season' });
  });

  it('adds the sector to a name only when another sector has it too', () => {
    expect(items.filter((i) => i.source_name === 'Boulevard')).toHaveLength(2);
    expect(find('Fireweed')).toBeUndefined();
    expect(find('Fireweed (Easy Rider)')).toBeDefined();
    expect(find('Fireweed (Gated Access Terrain)')).toBeDefined();
  });

  it('is as old as the older of the lifts and the trails', () => {
    const stuck = raw.lifts.replace(/("lastModified":\s*")\d{4}-\d{2}-\d{2}/g, '$12026-12-01');
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^2026-12-2/);
    expect(adapter.sourceChangedAt!({ ...raw, lifts: stuck }, config)).toMatch(/^2026-12-0/);
  });

  it('refuses a response without trails', () => {
    expect(() => adapter.parse({ ...raw, runs: '{"data":[]}' }, config)).toThrow('hoodmeadows: no runs');
  });
});
