import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('revelstoke');
const raw = loadFixtures('revelstoke');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const run = (id: string) => items.find((i) => i.source_id === id);

describe('revelstoke adapter', () => {
  it('reads the chairs, the runs and the zones, each once', () => {
    expect([count('lift', 'open'), count('lift')]).toEqual([3, 3]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([35, 19, 54]);
    expect(run('Stoke Base to Revelation Lodge: 007')).toMatchObject({ status: 'closed' }); // only in the report
    expect(items.find((i) => i.source_name === 'Kill the Banker')).toMatchObject({ status: 'closed', sector: 'Zones' });
    expect(items.filter((i) => /Blow Down|Coursier Way/.test(i.source_name))).toHaveLength(1);
  });

  it('keeps the stretches of one run apart', () => {
    expect(run('Stoke Chair: Snow Rodeo')).toMatchObject({ status: 'open', basis: 'groomed last night' });
    expect(run('Stoke Base to Revelation Lodge: Snow Rodeo')).toMatchObject({ status: 'open', basis: 'marginal conditions' });
    expect(run('Revelation Lodge to Village Base: Snow Rodeo')).toMatchObject({ status: 'closed', basis: 'out of bounds' });
  });

  it('works without the report, but not without the lifts page', () => {
    const alone = adapter.parse({ official: raw.official }, config);
    expect(alone.filter((i) => i.kind === 'run')).toHaveLength(44);
    expect(() => adapter.parse({ ...raw, official: '<p>Maintenance</p>' }, config)).toThrow('revelstoke: no runs');
  });

  it("doesn't guess at a state it doesn't know", () => {
    const odd = adapter.parse({ official: raw.official.replaceAll('Marginal', 'Standby') }, config);
    expect(odd.find((i) => i.source_name === 'Chopper')).toMatchObject({ status: 'unknown', raw_status: 'Standby' });
  });

  it("reads the page's own update time", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-25T08:18:38');
  });
});
