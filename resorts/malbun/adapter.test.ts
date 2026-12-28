import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('malbun');
const raw = loadFixtures('malbun');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');

describe('malbun adapter', () => {
  it('has the counts the report states, without fun parks', () => {
    expect(lifts.map((l) => l.source_name)).toEqual(['Hochegg', 'Täli', 'Sareis', 'Schneeflucht 2', 'Schneeflucht 1', 'malbi-park']);
    expect(lifts.every((l) => l.status === 'open')).toBe(true);
    expect(runs).toHaveLength(13);
    expect(runs.filter((r) => r.status === 'closed').map((r) => r.source_name)).toEqual(['Rennpiste', 'Trainingspiste']);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(11);
  });

  it('calls a run in preparation closed, and one with a state the legend lacks unknown', () => {
    const state = (n: number) => adapter.parse({ infosnow: raw.infosnow.replaceAll('/8/3.gif', `/8/${n}.gif`) }, config)
      .find((i) => i.source_name === 'Rennpiste')?.status;
    expect(state(2)).toBe('closed');
    expect(state(0)).toBe('unknown');
  });

  it('reads the hours, those of the Hochegg chairlift, and the update time', () => {
    expect(adapter.hours?.(raw, config)).toEqual([{ opens: '09:00', closes: '16:00' }]);
    expect(items.filter((i) => i.hours)).toEqual([expect.objectContaining({ kind: 'lift', source_name: 'Hochegg', hours: { opens: '08:30', closes: '16:00' } })]);
    expect(adapter.sourceChangedAt?.(raw, config, {})).toBe('2026-12-28T07:34:00');
  });

  it('reads the same from a file with Windows line endings', () => {
    expect(adapter.parse({ infosnow: raw.infosnow.replace(/\r?\n/g, '\r\n') }, config)).toEqual(items);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ infosnow: '<html></html>' }, config)).toThrow(/expected both/);
  });
});
