import { afterEach, describe, expect, it, vi } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('zermatt');
const raw = loadFixtures('zermatt');
const items = adapter.parse(raw, config);
const swiss = items.filter((i) => i.sector === 'Zermatt');
const italian = items.filter((i) => i.sector !== 'Zermatt');

afterEach(() => vi.restoreAllMocks());

describe('zermatt adapter', () => {
  it('takes the Swiss side from Infosnow and the Italian side from Cervinia', () => {
    // Taken at 18:00, when only the Gornergrat railway was running.
    expect(swiss.filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual([
      'Zermatt - Riffelalp',
      'Riffelalp - Riffelberg',
      'Riffelberg - Rotenboden',
      'Rotenboden - Gornergrat',
    ]);
    expect(swiss.some((i) => /Cielo Alto|Salette|Bontadini/.test(i.source_name))).toBe(false);
    expect(new Set(italian.map((i) => i.sector))).toEqual(new Set(['Breuil-Cervinia', 'Valtournenche']));
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('leaves out the entries for whole areas', () => {
    expect(italian.filter((i) => /^(cervinia|valtournenche)$/i.test(i.source_name))).toEqual([]);
  });

  it('reads the states of the Italian side', () => {
    const open = raw.cervinia.replace(/("nom":\s*"Cretaz[^}]*?"etat":\s*)"F"/, '$1"O"');
    expect(open).not.toBe(raw.cervinia);
    expect(adapter.parse({ ...raw, cervinia: open }, config).filter((i) => i.sector !== 'Zermatt' && i.status === 'open')).toHaveLength(1);
  });

  it('shows one side when the other fails, and fails only when both do', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(adapter.parse({ cervinia: raw.cervinia }, config)).toEqual(italian);
    expect(adapter.parse({ lifts: raw.lifts, slopes: raw.slopes }, config)).toEqual(swiss);
    expect(adapter.parse({ ...raw, cervinia: '<html>' }, config)).toEqual(swiss);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(() => adapter.parse({ cervinia: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({}, config)).toThrow(/no source answered/);
  });

  it('says when Cervinia last changed', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-25T16:42');
  });
});
