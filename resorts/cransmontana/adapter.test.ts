import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('cransmontana'), loadResortConfig('cransmontana'));

describe('cransmontana adapter', () => {
  it('reads every lift and piste, all closed on the evening of 28 Dec 2026', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(20);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(69);
    expect(new Set(items.map((i) => i.status))).toEqual(new Set(['closed']));
  });

  it('keeps the sections of one piste apart', () => {
    expect(items.filter((i) => i.source_name.startsWith('2 Chetseron')).map((i) => i.source_id).sort()).toEqual(['11814', '14576', '14577']);
  });

  it('reads Ski Video but not the snow parks with the same symbol', () => {
    expect(items.filter((i) => /Video|Snowpark|Brizzly/.test(i.source_name)).map((i) => i.source_id)).toEqual(['11516', '13350']);
  });
});
