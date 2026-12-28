import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('ahrntal');
const raw = loadFixtures('ahrntal');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const closed = (list: typeof items) => list.filter((i) => i.status === 'closed').map((i) => i.source_name).sort();

describe('ahrntal adapter', () => {
  it('reads the lifts and runs', () => {
    expect(lifts).toHaveLength(22);
    expect(runs).toHaveLength(60);
    expect(closed(lifts)).toEqual(['Sonnklar']);
    expect(closed(runs)).toEqual(['Gamslaiten | Sonnklar', 'Sonnklar', 'Speedline - Speedcheck']);
  });

  it('gives an item listed in several areas its own one', () => {
    const sector = (name: string) => lifts.find((l) => l.source_name === name)?.sector;
    expect(sector('Seenock')).toBe('Speikboden');
    expect(sector('Rein in Taufers – Berger Schlepplift')).toBe('Rein in Taufers');
    expect(sector('Family Skilift Weißenbach')).toBe('Weißenbach');
  });

  it('gives hours only where they are the same every day', () => {
    const hours = adapter.hours!(raw, config);
    expect(hours).toContainEqual({ item: 'Seenock', from: '2026-12-03', to: '2027-04-04', opens: '08:30', closes: '16:00' });
    expect(hours.some((h) => h.item === 'Family Skilift Weißenbach')).toBe(false);
  });

  it('leaves a missing state unknown', () => {
    const odd = { official: raw.official.replace(/"isOpen": ?true/, '"isOpen":null') };
    expect(adapter.parse(odd, config).filter((i) => i.status === 'unknown')).toHaveLength(1);
  });

  it('reads the response the same with Windows line endings', () => {
    expect(adapter.parse({ official: raw.official.replace(/\r?\n/g, '\r\n') }, config)).toEqual(items);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ official: '{"data":[]}' }, config)).toThrow(/unrecognised/);
  });
});
