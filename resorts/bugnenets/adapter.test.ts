import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('bugnenets');
const raw = loadFixtures('bugnenets');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

describe('bugnenets adapter', () => {
  it('reads the lifts', () => {
    expect(names('lift', 'open')).toEqual(['Petit-Marmet']);
    expect(names('lift', 'closed')).toEqual(['Savagnières', 'Plan-Marmet', 'Les Pointes', 'Chasseral', 'Le Rumont', 'Le Fornel']);
    expect(adapter.parse({ official: raw.official.replace('Ouvert', 'En attente') }, config).find((i) => i.source_name === 'Petit-Marmet')!.status).toBe('unknown');
  });

  it('dates the states by the snow report, and works without it', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T08:30:00');
    expect(adapter.sourceChangedAt!({ official: raw.official }, config)).toBeUndefined();
  });

  it('fails when the page has no lifts', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow('no lifts');
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
