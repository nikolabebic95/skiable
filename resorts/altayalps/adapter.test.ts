import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('altayalps');
const { official } = loadFixtures('altayalps');
const states = (html: string) => adapter.parse({ official: html }, config).map((i) => [i.source_name, i.status]);

describe('altayalps adapter', () => {
  it('reads the four lifts', () => {
    expect(states(official!)).toEqual([
      ['БКД-1', 'closed'],
      ['БКД-2', 'closed'],
      ['ККД-3', 'closed'],
      ['ККД-4', 'closed'],
    ]);
  });

  it('reads a running lift as open and other words as unknown', () => {
    expect(states(official!.replace('не работает', 'работает').replace('не работает', 'ремонт')).slice(0, 2)).toEqual([
      ['БКД-1', 'open'],
      ['БКД-2', 'unknown'],
    ]);
  });

  it('fails when the lifts are gone', () => {
    expect(() => states('<html></html>')).toThrow();
  });
});
