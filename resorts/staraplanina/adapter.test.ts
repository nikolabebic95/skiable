import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('staraplanina');
const items = adapter.parse(loadFixtures('staraplanina'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);
const lift = (name: string) => lifts.find((l) => l.source_name === name);

describe('staraplanina adapter', () => {
  it('parses all lifts and runs, skipping the ski roads', () => {
    expect(lifts).toHaveLength(6);
    expect(runs).toHaveLength(9);
    expect(runs.map((r) => r.source_id)).toEqual(['1', '1a', '2', undefined, '5', '5a', '7', '7a', '7b']);
    expect(items.find((i) => i.source_name.startsWith('Ski put'))).toBeUndefined();
  });

  it('reports a closed resort before the season (early December)', () => {
    expect(items.every((i) => i.status === 'closed' && i.raw_status === 'Ne')).toBe(true);
  });

  it('maps known items', () => {
    expect(lift('Jabučko ravnište')?.kind).toBe('lift'); // gondola
    expect(lift('Babin zub')?.kind).toBe('lift'); // "Četvorosed"
    expect(lift('Dečiji park')?.kind).toBe('lift'); // "Pokretna traka"
    expect(run('5a')).toMatchObject({ source_name: 'Babin zub', sector: 'Babin zub' });
    expect(run('7b')?.source_name).toBe('Jabučko ravnište');
    expect(runs.find((r) => !r.source_id)?.source_name).toBe('Dečiji park');
  });

  it('maps "Da" to open', () => {
    const html = loadFixtures('staraplanina').skijalista.replace(/(<td[^>]*views-field-field-u-funkciji[^>]*>\s*<span>)Ne/, '$1Da');
    expect(adapter.parse({ skijalista: html }, config).find((i) => i.kind === 'lift')).toMatchObject({ source_name: 'Jabučko ravnište', status: 'open' });
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ skijalista: '<html><body>nope</body></html>' }, config)).toThrow(/staraplanina/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
