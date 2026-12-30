import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('serles'), loadResortConfig('serles'));
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id ?? i.source_name);

describe('serles adapter', () => {
  it('reads runs and lifts with their state', () => {
    expect(names('run', 'open')).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(names('lift', 'open')).toHaveLength(5);
  });
});
