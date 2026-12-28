import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('snowbird');
const raw = loadFixtures('snowbird');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, name: string) => items.find((i) => i.kind === kind && i.source_name === name);

describe('snowbird adapter', () => {
  it('counts the open lifts and runs', () => {
    expect(runs).toHaveLength(175);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(162);
    expect(lifts).toHaveLength(14);
    expect(lifts.every((l) => l.status === 'open')).toBe(true);
  });

  it('reads states, areas and hours', () => {
    expect(find('run', 'Lower Bassackwards')).toMatchObject({ status: 'open', sector: 'Gad Valley' });
    expect(find('run', 'Road to Provo')).toMatchObject({ status: 'closed', sector: 'Gad Valley' });
    expect(find('lift', 'Aerial Tram')).toMatchObject({ status: 'open', hours: { opens: '09:00', closes: '15:45' } });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '17:00' }]);
  });

  it('leaves out the hiking and bike trails', () => {
    expect(raw.official).toContain('Observation Point Trail');
    expect(find('run', 'Observation Point Trail')).toBeUndefined();
  });
});
