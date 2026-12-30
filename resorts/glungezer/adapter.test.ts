import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('glungezer'), loadResortConfig('glungezer'));
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id ?? i.source_name);

describe('glungezer adapter', () => {
  it('reads runs and lifts with their state', () => {
    expect(names('run', 'open')).toHaveLength(7);
    expect(names('run', 'closed').sort()).toEqual(['1a', '1b', '7']);
    expect(names('lift', 'open')).toHaveLength(6);
  });
});
