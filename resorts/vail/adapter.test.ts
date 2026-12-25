import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('vail');
const raw = loadFixtures('vail');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (name: string) => items.find((i) => i.source_name === name);

describe('vail adapter', () => {
  it('agrees with the totals the page itself shows', () => {
    expect(runs).toHaveLength(277);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(166);
    expect(lifts).toHaveLength(34);
  });

  it("takes a lift's number from its name, for matching", () => {
    expect(find("Earl's Express #38")).toMatchObject({ source_id: '38', status: 'closed' });
    expect(find('Gondola One')?.source_id).toBeUndefined();
  });
});