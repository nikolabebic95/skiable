import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('gstaad'), loadResortConfig('gstaad'));

describe('gstaad adapter', () => {
  it('leaves out Glacier 3000', () => {
    expect(items.filter((i) => /scex rouge|olden|cabane|quille|tsanfleuron/i.test(i.source_name))).toEqual([]);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(33);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(75);
  });

  it('takes run numbers without the leading zero', () => {
    const ids = items.filter((i) => i.kind === 'run').map((i) => i.source_id);
    expect(ids).toContain('5');
    expect(ids).not.toContain('05');
  });
});
