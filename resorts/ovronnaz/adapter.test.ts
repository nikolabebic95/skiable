import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('ovronnaz'), loadResortConfig('ovronnaz'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('ovronnaz adapter', () => {
  it('closes the runs that are being prepared for the morning', () => {
    expect(count('lift')).toEqual([7, 7]);
    expect(count('run')).toEqual([0, 11]);
    expect(named('Bougnonne')).toEqual([['lift', 'D', 'open'], ['run', '3', 'closed']]);
    expect(named('Petite Creuse')).toEqual([['run', '2', 'closed']]);
  });
});
