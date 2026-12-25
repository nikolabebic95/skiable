import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('mayrhofen'), loadResortConfig('mayrhofen'));

describe('mayrhofen adapter', () => {
  it('keeps the two lifts called Babylift apart', () => {
    expect(items.filter((i) => i.source_name === 'Babylift').map((i) => i.source_id)).toEqual(['L_70452', 'L_70625']);
    expect(items.find((i) => i.source_name === 'Babylift Penkenjoch')?.source_id).toBeUndefined();
  });
});
