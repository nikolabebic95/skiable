import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResort, resortIds } from '../../scripts/lib/resorts.ts';

const resorts = (await Promise.all(resortIds([]).map(loadResort))).filter(({ config }) =>
  config.status_sources.some((s) => s.key === 'dss' && s.fixture_url),
);

describe('the Open Data Hub response all Dolomiti Superski resorts share', () => {
  it('is one request', () => {
    expect(resorts.length).toBeGreaterThan(1);
    expect(new Set(resorts.map(({ config }) => config.status_sources.find((s) => s.key === 'dss')!.url)).size).toBe(1);
  });

  it('gives each resort only its own items', () => {
    const own = resorts.map(({ config }) => loadFixtures(config.id));
    const all = new Map(own.flatMap((raw) => (JSON.parse(raw.dss) as { Items: { Id: string }[] }).Items.map((i) => [i.Id, i])));
    const dss = JSON.stringify({ TotalResults: all.size, Items: [...all.values()] });
    const states = (items: { kind: string; source_name: string; raw_status?: string }[]) => items.map((i) => `${i.kind} ${i.source_name}: ${i.raw_status}`).sort();
    resorts.forEach(({ config, adapter }, n) => {
      expect(states(adapter.parse({ ...own[n], dss }, config)), config.id).toEqual(states(adapter.parse(own[n], config)));
    });
  });
});
