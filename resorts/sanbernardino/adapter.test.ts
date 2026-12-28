import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('sanbernardino'), loadResortConfig('sanbernardino'));

describe('sanbernardino adapter', () => {
  it('reads the numbers and letters of both areas as ids', () => {
    const ids = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.source_id);
    expect(ids('run')).toEqual(expect.arrayContaining(['1', '10', '14', 'B', 'E']));
    expect(ids('lift')).toEqual(expect.arrayContaining(['1', 'A', 'G']));
    expect(items.map((i) => i.source_name)).toContain('10 Gare');
  });
});
