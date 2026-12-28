import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('serrechevalier');
const raw = loadFixtures('serrechevalier');

describe('serrechevalier adapter', () => {
  const items = adapter.parse(raw, config);
  const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

  it("counts the same open runs as the site's own totals", () => {
    expect([count('run', 'open'), count('run')]).toEqual([11, 82]);
    expect([count('lift', 'open'), count('lift')]).toEqual([10, 57]);
  });

  it('takes the valley from the block an item is in', () => {
    expect(items.find((i) => i.source_name === 'Télésiège YRET')).toMatchObject({ kind: 'lift', status: 'closed', sector: 'Monêtier' });
  });

  it.each([
    ['open', "Prévision d'ouverture", 'closed', 'planned to open'],
    ['forecast', "Prévision d'ouverture", 'closed', 'planned to open'],
    ['open', 'Something new', 'unknown', undefined],
    ['something-new', 'Ouvert', 'unknown', undefined],
  ])('reads the code "%s" with the text "%s" as %s', (code, text, status, basis) => {
    const { content } = JSON.parse(raw.official);
    content['Monêtier/lift'] = content['Monêtier/lift'].replace(
      /(Télésiège YRET.*?data-opening-status=")closed(".*?)Fermé/s,
      (_: string, before: string, between: string) => before + code + between + text,
    );
    const item = adapter.parse({ official: JSON.stringify({ content }) }, config).find((i) => i.source_name === 'Télésiège YRET');
    expect([item?.status, item?.basis]).toEqual([status, basis]);
  });

  it('refuses a response without one of the valleys', () => {
    const { content } = JSON.parse(raw.official);
    delete content['Briançon/lift'];
    expect(() => adapter.parse({ official: JSON.stringify({ content }) }, config)).toThrow(/no lifts for Briançon/);
  });
});
