import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('axamerlizum'), loadResortConfig('axamerlizum'));
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id ?? i.source_name);

describe('axamerlizum adapter', () => {
  it('reads runs and lifts, with the doubled ski route once and without the village lift', () => {
    expect(names('run', 'open')).toHaveLength(23);
    expect(names('run', 'closed').sort()).toEqual(['10', '11', '11a', '15', '16', '18', '19', '5c', 'Axamer Kögele - Skiroute']);
    expect(names('lift', 'open')).toHaveLength(7);
    expect(names('lift', 'closed')).toEqual(['F Birgitzköpfl', 'K Götzner Grube']);
  });
});
