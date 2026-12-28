import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('villars'), loadResortConfig('villars'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('villars adapter', () => {
  it('reads the lifts and runs without Glacier 3000', () => {
    expect(count('lift')).toEqual([28, 32]);
    expect(count('run')).toEqual([28, 48]);
    expect(items.map((i) => i.source_name)).not.toContain('Cabane - Scex Rouge');
    expect(items.filter((i) => i.source_id === '17').map((i) => i.source_name)).toEqual(['Chaux Ronde Bleu']);
    expect(items.filter((i) => i.kind === 'run' && parseInt(i.source_id ?? '') >= 100)).toEqual([]);
  });
});
