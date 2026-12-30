import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('schlick2000');
const parse = (official: string) => adapter.parse({ official }, loadResortConfig('schlick2000'));

describe('schlick2000 adapter', () => {
  it('reads pistes, ski routes and lifts', () => {
    const items = parse(raw.official);
    const runs = items.filter((i) => i.kind === 'run');
    expect(runs).toHaveLength(23);
    expect(runs.filter((i) => !i.source_id).map((i) => i.source_name)).toEqual(['Skiroute Sennjoch', 'Skiroute Kreuzjoch']);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(11);
    expect(new Set(items.map((i) => i.status))).toEqual(new Set(['open']));
  });

  it.each([['fa-xmark', 'closed'], ['fa-tilde', 'closed'], ['fa-question', 'unknown']])('reads the icon %s as %s', (icon, status) => {
    expect(new Set(parse(raw.official.replaceAll('fa-check', icon)).map((i) => i.status))).toEqual(new Set([status]));
  });
});
