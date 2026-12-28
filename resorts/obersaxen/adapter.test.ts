import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('obersaxen'), loadResortConfig('obersaxen'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('obersaxen adapter', () => {
  it('reads the lifts and runs, and gives a lift without a state none', () => {
    expect(count('lift')).toEqual([13, 17]);
    expect(count('run')).toEqual([27, 48]);
    expect(items.find((i) => i.source_id === '24a')).toMatchObject({ source_name: 'Tegia Dado - Kreuzung Vogeltobel', status: 'open' });
    expect(items.find((i) => i.source_id === '24b')).toMatchObject({ source_name: 'Kreuzung Vogeltobel - Valata', status: 'closed' });
    expect(items.find((i) => i.source_id === 'B7')?.status).toBe('unknown');
  });
});
