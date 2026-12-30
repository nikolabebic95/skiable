import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('adelbodenlenk'), loadResortConfig('adelbodenlenk'));
const open = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];

describe('adelbodenlenk adapter', () => {
  it('has only the linked area between Adelboden and Lenk', () => {
    expect(open('lift')).toEqual([23, 27]);
    expect(open('run')).toEqual([48, 61]);
    expect(items.filter((i) => /Betelberg|Tschenten|Engstligenalp|Elsigen|Oeschinen/.test(i.source_name))).toEqual([]);
  });

  it('has its fun slopes as runs, and keeps the two items numbered 54 apart', () => {
    const run = (name: string) => items.find((i) => i.kind === 'run' && i.source_name === name);
    expect(run('Vogellisi Piste')).toMatchObject({ status: 'open' });
    expect(run('FunSlope Bühlberg')).toMatchObject({ source_id: '19' });
    expect(run('Wolfspiste')).toBeDefined();
    expect(run('Wolfspiste')).not.toHaveProperty('source_id');
    expect(run('Speedmessstrecke Luegli')).not.toHaveProperty('source_id');
  });
});
