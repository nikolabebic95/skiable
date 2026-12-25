import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('grimentzzinal'), loadResortConfig('grimentzzinal'));
const open = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('grimentzzinal adapter', () => {
  it('leaves out Vercorin', () => {
    expect(open('lift')).toEqual([21, 21]);
    expect(open('run')).toEqual([29, 46]);
    expect(items.filter((i) => i.kind === 'lift' && /^[A-K]$/.test(i.source_id ?? ''))).toEqual([]);
  });
});
