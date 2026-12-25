import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('bormio');
const raw = loadFixtures('bormio');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const run = (name: string) => runs.find((r) => r.source_name === name);

describe('bormio adapter', () => {
  it('reads only the Bormio area, on 25 Dec 2026', () => {
    expect(lifts).toHaveLength(12);
    expect(runs).toHaveLength(35);
    expect(lifts.filter((l) => l.status === 'open').map((l) => l.source_name)).toEqual([
      'Pian dei Larici', 'Gipeto', 'Marmotta', 'Ciuk - Laghetti', 'Bormio - Bormio 2000', 'Scoiattoli 2', 'Scoiattoli 1',
    ]);
    expect(run('A4 Stelvio')?.status).toBe('open');
    expect(run('A3 Stelvio')?.status).toBe('closed');
  });

  it('gives the access gondola its hours', () => {
    expect(lifts.filter((l) => l.hours).map((l) => [l.source_name, l.hours])).toEqual([
      ['Bormio - Bormio 2000', { opens: '08:30', closes: '17:00', last_ascent: '16:30' }],
    ]);
  });

  it('reads when the area was last updated', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^2026-12-25T\d{2}:\d{2}:\d{2}$/);
  });

  it('calls an unfamiliar icon unknown', () => {
    const at = raw.impianti.search(/Ski area Bormio\r?\n/);
    const html = raw.impianti.slice(0, at) + raw.impianti.slice(at).replace('alt="Chiuso"', 'alt="In preparazione"');
    expect(adapter.parse({ impianti: html }, config)[0].status).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ impianti: '<html></html>' }, config)).toThrow(/not found/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
