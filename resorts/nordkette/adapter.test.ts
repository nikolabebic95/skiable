import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('nordkette');
const parse = (official: string) => adapter.parse({ official }, loadResortConfig('nordkette'));

describe('nordkette adapter', () => {
  it('reads the lifts, pistes and ski routes', () => {
    const items = parse(raw.official);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(6);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(9);
    expect(new Set(items.map((i) => i.status))).toEqual(new Set(['closed']));
  });

  it('takes only a clear word for open', () => {
    const statuses = (word: string) => new Set(parse(raw.official.replaceAll('geschlossen', word)).map((i) => i.status));
    expect(statuses('geöffnet')).toEqual(new Set(['open']));
    expect(statuses('teilweise geöffnet')).toEqual(new Set(['unknown']));
  });
});
