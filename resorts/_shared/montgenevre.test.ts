import { describe, expect, it } from 'vitest';
import { montgenevreAdapter } from './montgenevre.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('vialattea');
const raw = loadFixtures('vialattea');
const adapter = montgenevreAdapter({ CLAVIERE: 'Claviere', "SAUZE D'OULX": "Sauze d'Oulx" });
const items = adapter.parse(raw, config);

describe('Montgenèvre snow page', () => {
  it('reads only the given sectors', () => {
    expect(new Set(items.map((i) => i.sector))).toEqual(new Set(['Claviere', "Sauze d'Oulx"]));
    expect(items.some((i) => i.source_name === 'La Durance')).toBe(false);
  });

  it('maps states, and leaves an unfamiliar one unknown', () => {
    const of = (page: string) => montgenevreAdapter({ CLAVIERE: 'Claviere' }).parse({ official: page }, config).find((i) => i.source_name === '91 baby');
    const with_ = (state: string) => raw.official.replace(/(91 baby<\/div><div class="status">)ouvert/, `$1${state}`);
    expect(of(raw.official)?.status).toBe('open');
    expect(of(with_('fermé'))?.status).toBe('closed');
    expect(of(with_('hors période'))?.status).toBe('closed');
    expect(of(with_('en préparation'))?.status).toBe('unknown');
  });

  it('reads when the page was last updated', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^2026-12-28T15:\d\d:00$/);
    expect(adapter.sourceChangedAt!({ official: '<p></p>' }, config)).toBeUndefined();
  });

  it('reads the page the same with Windows line endings', () => {
    expect(adapter.parse({ official: raw.official.replace(/\r?\n/g, '\r\n') }, config)).toEqual(items);
  });

  it('throws when the page or a sector is missing', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => montgenevreAdapter({ NOWHERE: 'Nowhere' }).parse(raw, config)).toThrow(/no runs or lifts for "NOWHERE"/);
  });
});
