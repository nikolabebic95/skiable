import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('gurgl'), loadResortConfig('gurgl'));

describe('gurgl adapter', () => {
  it('keeps the two runs numbered 6 apart', () => {
    const id = (name: RegExp) => items.find((i) => i.kind === 'run' && name.test(i.source_name))?.source_id;
    expect(id(/Wiesenlift/)).toBe('6 R_84684');
    expect(id(/Familienabfahrt/)).toBe('6 R_84752');
    expect(id(/6a Festkogl/)).toBe('6a');
  });
});
