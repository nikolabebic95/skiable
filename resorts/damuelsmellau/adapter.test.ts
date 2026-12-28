import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('damuelsmellau'), loadResortConfig('damuelsmellau'));

describe('damuelsmellau adapter', () => {
  it('keeps the same number in Damüls and Faschina apart', () => {
    const ids = items.filter((i) => i.kind === 'run').map((i) => i.source_id);
    expect(ids).toContain('1 R_69197');
    expect(ids).toContain('1 R_68637');
  });

  it('drops the kind of lift from the name', () => {
    const lifts = items.filter((i) => i.kind === 'lift').map((i) => i.source_name);
    expect(lifts).toEqual(expect.arrayContaining(['Ragaz', 'Mellaubahn', 'Walisgaden', 'Guggernülli', 'Übungslift Faschina']));
  });

  it('leaves out the night skiing entry', () => {
    expect(items.filter((i) => /nachtski/i.test(i.source_name))).toEqual([]);
  });
});
