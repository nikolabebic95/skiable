import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('whitewater');
const raw = loadFixtures('whitewater');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('whitewater adapter', () => {
  it('reads the lifts', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([4, 1]);
    expect(find('Glory Chair')).toEqual({ kind: 'lift', source_name: 'Glory Chair', status: 'closed', raw_status: 'Closed' });
  });

  it('does not take grooming for open: only the avalanche closures say whether a run is open', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([8, 0, 44]);
    expect(find('Little Mucker')).toMatchObject({ status: 'unknown', raw_status: 'Freshly Groomed', sector: 'Raven' });
    expect(find("Upper Goat's")).toMatchObject({ status: 'open', basis: 'from the avalanche closures' });
  });

  it('lists a run that is in both lists once, with its closure state', () => {
    const feed = JSON.parse(raw.official);
    feed.lifts.avalanche.runs.lower_motherlode = { key: 'closed', label: 'Closed' };
    const runs = adapter.parse({ official: JSON.stringify(feed) }, config).filter((i) => i.source_name === 'Lower Motherlode');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'closed', sector: 'Summit' });
  });

  it('counts a lift on standby as closed, and leaves a state it does not know unknown', () => {
    const raven = (key: string) => {
      const feed = JSON.parse(raw.official);
      feed.lifts.terrain.runs.raven_chair = { key, label: key };
      return find('Raven Chair', adapter.parse({ official: JSON.stringify(feed) }, config));
    };
    expect(raven('standby')).toMatchObject({ status: 'closed', basis: 'on standby' });
    expect(raven('partial')).toMatchObject({ status: 'unknown', raw_status: 'partial' });
  });

  it('refuses a feed without lifts', () => {
    expect(() => adapter.parse({ official: '{}' }, config)).toThrow('whitewater: parsed 0 lifts');
  });

  it("reads the report's time", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T05:58:00');
  });
});
