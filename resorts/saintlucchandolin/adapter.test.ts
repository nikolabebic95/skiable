import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('saintlucchandolin'), loadResortConfig('saintlucchandolin'));
const open = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('saintlucchandolin adapter', () => {
  it('reads every run and lift, with a key for all but two drawn as one', () => {
    expect(open('lift')).toEqual([13, 15]);
    expect(open('run')).toEqual([26, 39]);
    expect(items.filter((i) => !i.source_id).map((i) => i.source_name)).toEqual(['10 Digue', '7 Piste de luge']);
  });
});
