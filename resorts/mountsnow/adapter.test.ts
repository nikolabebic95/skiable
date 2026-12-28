import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('mountsnow');
const raw = loadFixtures('mountsnow');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('mountsnow adapter', () => {
  it('reads every run and lift', () => {
    expect(runs).toHaveLength(86);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(10);
    expect(lifts).toHaveLength(18);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(8);
  });

  it("reads the feed's OnHold as on hold", () => {
    expect(find('Bluebird Express')).toMatchObject({ raw_status: 'OnHold', status: 'closed', basis: 'on hold' });
  });

  it('drops hours that end before they start', () => {
    // The feed has 08:00-04:00 for Apollo.
    expect(find('Apollo')?.status).toBe('open');
    expect(find('Apollo')?.hours).toBeUndefined();
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:00', closes: '16:00' }]);
  });
});
