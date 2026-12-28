import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('jungfrau');
const raw = loadFixtures('jungfrau');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;

describe('jungfrau adapter', () => {
  it('reads the lifts and pistes of 28 Dec 2026', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([28, 4]);
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([43, 42]);
  });

  it('keeps sections and areas that share a number or name apart', () => {
    expect(new Set(items.map((i) => `${i.kind}:${i.source_id}`)).size).toBe(items.length);
    const lauberhorn = items.filter((i) => ['wengen-129', 'wengen-125'].includes(i.source_id!));
    expect(lauberhorn.map((i) => i.source_name)).toEqual(expect.arrayContaining(['45 Lauberhorn-Start - Hanneggbrücke', '45 Hanneggbrücke - Innerwengen']));
  });

  it("counts a piste that isn't available as closed and an unfamiliar state as unknown", () => {
    expect(items.find((i) => i.source_id === 'wengen-103')).toMatchObject({ status: 'closed', raw_status: 'UNAVAILABLE' });
    const report = JSON.parse(raw.report);
    for (const area of report.resorts) for (const t of area.tracks) t.status = 'SOMETHING_NEW';
    const runs = adapter.parse({ report: JSON.stringify(report) }, config).filter((i) => i.kind === 'run');
    expect(new Set(runs.map((r) => r.status))).toEqual(new Set(['unknown']));
  });

  it('dates the report by the area that changed longest ago', () => {
    const report = JSON.parse(raw.report);
    report.resorts.find((a: { resort: { id: string } }) => a.resort.id === 'grindelwald_first').lastUpdated = '2026-12-20T08:00:00Z';
    expect(adapter.sourceChangedAt!({ report: JSON.stringify(report) }, config)).toBe('2026-12-20T08:00:00Z');
  });

  it('throws when an area is missing', () => {
    expect(() => adapter.parse({ report: '{"resorts":[]}' }, config)).toThrow(/no lifts or pistes/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
