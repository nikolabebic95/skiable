import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('devoluy'), loadResortConfig('devoluy'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('devoluy adapter', () => {
  it('counts only what is open now, not what is planned or delayed', () => {
    expect([count('run', 'open'), count('run')]).toEqual([44, 55]);
    expect([count('lift', 'open'), count('lift')]).toEqual([14, 20]);
  });
});
