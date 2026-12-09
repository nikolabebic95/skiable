import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('zlatibor');
const items = adapter.parse(loadFixtures('zlatibor'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);

describe('zlatibor adapter', () => {
  it('parses lifts, runs and ski roads, excluding the rail bob and bike trails', () => {
    expect(lifts.map((l) => l.source_name)).toEqual(['Tornik', 'Krnevo plandište', 'Bandera', 'Pokretna traka velika', 'Pokretna traka tunel']);
    expect(runs).toHaveLength(9);
    expect(runs.filter((r) => r.source_id).map((r) => r.source_id)).toEqual(['1', '1a', '1b', '2', '2a', '3']);
    for (const name of ['Bob na šinama', 'Ribnica', 'Beli kamen', 'Previja']) {
      expect(items.find((i) => i.source_name === name)).toBeUndefined();
    }
  });

  it('keeps ski roads without a number, so they do not collide with run numbers', () => {
    const roads = runs.filter((r) => r.sector === 'Ski putevi');
    expect(roads.map((r) => r.source_name)).toEqual(['Ribnički put', 'Vezni put Bandera', 'Vezni put Tornik']);
    expect(roads.every((r) => r.source_id === undefined)).toBe(true);
  });

  it('reports the resort closed before the season (early December)', () => {
    expect(items.every((i) => i.status === 'closed' && i.raw_status === 'Ne')).toBe(true);
    expect(run('1')?.source_name).toBe('Čigota');
    expect(run('2a')?.source_name).toBe('Tornik');
  });

  it('maps Da to open', () => {
    const html = loadFixtures('zlatibor').skijalista.replace(/(<td[^>]*views-field-field-u-funkciji[^>]*>\s*<span>)Ne/, '$1Da');
    expect(adapter.parse({ skijalista: html }, config).find((i) => i.source_name === 'Tornik' && i.kind === 'lift')).toMatchObject({ status: 'open', raw_status: 'Da' });
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ skijalista: '<html><body>nope</body></html>' }, config)).toThrow(/zlatibor/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});

describe('zlatibor hours', () => {
  const hc = loadResortConfig('zlatibor');
  const hraw = loadFixtures('zlatibor');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads the hours column', () => {
    expect(hours('Tornik')).toEqual({ opens: '10:00', closes: '17:00' });
    expect(withHours('lift')).toBe(5);
  });
});
