import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('patscherkofel'), loadResortConfig('patscherkofel'));
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id ?? i.source_name);

describe('patscherkofel adapter', () => {
  it('reads each run once, by its number', () => {
    expect(names('run', 'open')).toHaveLength(12);
    expect(names('run', 'closed')).toEqual(['6a', '7', '9']);
  });

  it('leaves the gondola unknown while only one of its sections is open', () => {
    expect(names('lift', 'unknown')).toEqual(['Patscherkofelbahn Sektion I', 'Patscherkofelbahn Sektion II']);
    expect(names('lift', 'open')).toHaveLength(5);
  });
});
