import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('elfer'), loadResortConfig('elfer'));
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id ?? i.source_name);

describe('elfer adapter', () => {
  it('reads the lifts; the page has no pistes', () => {
    expect(names('lift', 'open')).toHaveLength(4);
    expect(items).toHaveLength(4);
  });
});
