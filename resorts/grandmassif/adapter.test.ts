import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('grandmassif');
const cfg = loadResortConfig('grandmassif');
const items = adapter.parse(raw, cfg);
const find = (name: string, from = items) => from.find((i) => i.source_name === name);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('grandmassif adapter', () => {
  it('reads the lifts and runs of all five stations', () => {
    expect([count('lift', 'open'), count('lift')]).toEqual([10, 64]);
    expect([count('run', 'open'), count('run')]).toEqual([1, 163]);
    expect(new Set(items.map((i) => i.sector))).toEqual(new Set(['Flaine', 'Les Carroz', 'Morillon', 'Samoëns', 'Sixt']));
    expect(count('lift', 'unknown') + count('run', 'unknown')).toBe(0);
  });

  it('reads a lift with its hours', () => {
    expect(find('tc aup de veran')).toMatchObject({ kind: 'lift', status: 'open', hours: { opens: '09:00', closes: '16:00' } });
  });

  it("doesn't count what is only planned as open", () => {
    expect(find('erable')).toMatchObject({ status: 'closed', basis: 'planned to open', raw_status: 'Prévision' });
  });

  it("doesn't count what is reserved for racing as open", () => {
    expect(find('tk stade de slalom')).toMatchObject({ status: 'closed', basis: 'not open to everyone', raw_status: 'Ouvert' });
  });

  it('says when a run is open only down to a marker', () => {
    const open = (html: string, name: string) => html.replace(new RegExp(`(>${name}</span><span class="[^"]*">)[^<]*`), '$1Ouvert');
    const later = adapter.parse({ ...raw, carroz: open(raw.carroz, 'combe haut'), morillon: open(raw.morillon, 'sairon') }, cfg);
    expect(find('combe haut', later)).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(find('sairon', later)).toMatchObject({ status: 'open', basis: 'partly open' });
  });

  it('reads the parks and stadiums among the activities, not the walks or ski touring', () => {
    expect(find('topaze')).toMatchObject({ kind: 'run', status: 'closed' });
    expect(find('stade de slalom')).toMatchObject({ status: 'closed', basis: 'not open to everyone' });
    expect(find('sarbotte')).toBeUndefined();
    expect(items.filter((i) => i.kind === 'run' && i.source_name === 'plein soleil')).toHaveLength(1);
  });

  it('adds the station to names that two stations share', () => {
    expect(items.filter((i) => /^(blanchot|chamois)/.test(i.source_name)).map((i) => i.source_name).sort()).toEqual([
      'blanchot (Les Carroz)',
      'blanchot (Samoëns)',
      'chamois (Les Carroz)',
      'chamois (Samoëns)',
    ]);
  });

  it('fails when a station has no states', () => {
    expect(() => adapter.parse({ ...raw, sixt: '<div></div>' }, cfg)).toThrow('Sixt');
  });
});
