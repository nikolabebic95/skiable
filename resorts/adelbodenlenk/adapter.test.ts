import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('adelbodenlenk'), loadResortConfig('adelbodenlenk'));
const open = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('adelbodenlenk adapter', () => {
  it('has only the linked area between Adelboden and Lenk', () => {
    expect(open('lift')).toEqual([23, 27]);
    expect(open('run')).toEqual([43, 56]);
    expect(items.filter((i) => /Betelberg|Tschenten|Engstligenalp|Elsigen|Oeschinen/.test(i.source_name))).toEqual([]);
  });
});
