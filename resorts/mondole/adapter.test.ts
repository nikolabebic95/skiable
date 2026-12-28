import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('mondole');
const raw = loadFixtures('mondole');
const items = adapter.parse(raw, config);
const stateOf = (name: string, from = items) => from.find((i) => i.source_name === name)?.status;
const count = (sector: string, kind: string) => {
  const own = items.filter((i) => i.sector === sector && i.kind === kind);
  return [own.filter((i) => i.status === 'open').length, own.length];
};

describe('mondole adapter', () => {
  it('reads the three stations, on 25 Dec 2026', () => {
    expect(count('Prato Nevoso', 'lift')).toEqual([4, 5]);
    expect(count('Prato Nevoso', 'run')).toEqual([6, 14]);
    expect(count('Frabosa Soprana', 'lift')).toEqual([0, 7]);
    expect(count('Frabosa Soprana', 'run')).toEqual([0, 13]);
    // The page's own headings say 9 of 11 lifts and 10 of 28 runs; restaurants aren't runs.
    expect(count('Artesina', 'lift')).toEqual([9, 11]);
    expect(count('Artesina', 'run')).toEqual([10, 28]);
  });

  it('reads states by name', () => {
    expect(stateOf('Blu 8')).toBe('open');
    expect(stateOf('Traski 2')).toBe('closed');
    expect(stateOf('6 Easy')).toBe('open');
    expect(stateOf('3b Tre bis')).toBe('closed');
    expect(stateOf('ROCCHE GIARDINA')).toBe('closed');
    expect(stateOf('A21 SELLETTA')).toBe('open');
    expect(stateOf('A8 LIBERA')).toBe('closed');
  });

  it('calls unfamiliar states unknown', () => {
    const changed = adapter.parse({
      prato: raw.prato.replace(/(<li\b[^>]*pn-bulletin-row[^>]*data-state=")[a-z]+"/, '$1partial"'),
      artesina: raw.artesina.replace(/\/(?:un)?checked\.png/, '/warning.png'),
    }, config);
    expect(changed.filter((i) => i.status === 'unknown').map((i) => i.raw_status)).toEqual(['partial', 'warning.png']);
  });

  it('dates the states by the page that changed longest ago', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^2026-12-21T/);
    const later = { ...raw, prato: raw.prato.replace(/datetime="2026-12-21/g, 'datetime="2026-12-25') };
    expect(adapter.sourceChangedAt!(later, config)).toBe('2026-12-24T17:01:00+01:00');
  });

  it('reads pages with Windows line endings the same', () => {
    const crlf = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.replace(/\r?\n/g, '\r\n')]));
    expect(adapter.parse(crlf, config)).toEqual(items);
    expect(adapter.sourceChangedAt!(crlf, config)).toBe(adapter.sourceChangedAt!(raw, config));
  });

  it('throws when a page is missing or has nothing on it', () => {
    expect(() => adapter.parse({ prato: raw.prato }, config)).toThrow(/missing/);
    expect(() => adapter.parse({ ...raw, artesina: '<html></html>' }, config)).toThrow(/Artesina/);
    expect(() => adapter.parse({ ...raw, prato: '<html></html>' }, config)).toThrow(/Prato Nevoso/);
  });
});
