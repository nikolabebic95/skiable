import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sunvalley');
const raw = loadFixtures('sunvalley');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, name: string) => items.find((i) => i.kind === kind && i.source_name === name);

describe('sunvalley adapter', () => {
  it("agrees with the page's own totals for Bald Mountain", () => {
    // "63 / 109 Open" doesn't count the four terrain parks, all closed.
    expect(runs).toHaveLength(109 + 4);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(63);
    expect(lifts).toHaveLength(12);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(9);
  });

  it('reads states, areas and hours', () => {
    expect(find('run', 'Mayday Bowl')).toMatchObject({ status: 'open', sector: 'Bowls', raw_status: 'Trail Open' });
    expect(find('run', 'Lower Broadway')).toMatchObject({ status: 'closed', sector: 'Seattle Ridge' });
    expect(find('lift', 'Broadway')).toMatchObject({ status: 'closed', raw_status: 'Lift Closed' });
    expect(find('lift', 'Roundhouse Express')).toMatchObject({ status: 'open', hours: { opens: expect.any(String), closes: expect.any(String) } });
  });

  it('leaves out Dollar Mountain', () => {
    expect(find('lift', 'Elkhorn')).toBeUndefined();
  });

  it('dates the report', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-25T05:46:00');
  });
});
