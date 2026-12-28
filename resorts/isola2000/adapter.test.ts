import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('isola2000'), loadResortConfig('isola2000'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('isola2000 adapter', () => {
  it('counts the same open runs as the site of the resort', () => {
    expect([count('run', 'open'), count('run')]).toEqual([31, 45]);
    expect([count('lift', 'open'), count('lift')]).toEqual([12, 17]);
  });
});
