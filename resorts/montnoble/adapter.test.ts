import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('montnoble');
const raw = loadFixtures('montnoble');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

describe('montnoble adapter', () => {
  it('reads the lifts', () => {
    expect(names('lift', 'open')).toEqual(['La Dzorniva', 'La Vachette', 'Les Planards', 'La Combe']);
    const first = (state: string) => adapter.parse({ official: raw.official.replace('Ouvert', state) }, config)[0].status;
    expect(first('Fermé')).toBe('closed');
    expect(first('En attente')).toBe('unknown');
  });

  it("dates the states by the day's piste report", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T00:00:00');
  });

  it('fails when the page has no lifts', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow('no lifts');
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
