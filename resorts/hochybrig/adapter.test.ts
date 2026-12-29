import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('hochybrig');
const raw = loadFixtures('hochybrig');
const items = adapter.parse(raw, config);

describe('hochybrig adapter', () => {
  it('reads the lifts and runs with the states the report shows', () => {
    const closed = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'closed').map((i) => i.source_id ?? i.source_name);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(13);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(22);
    expect(closed('lift')).toEqual([]);
    expect(closed('run')).toEqual(['6', '11', '1', 'Abfahrtsroute Illgau (Skisafari)', 'Abfahrsroute Ibergeregg', 'Abfahrtsroute Laucheren']);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('takes the state from the icon, and calls one it does not know unknown', () => {
    const sternen = (n: number) => adapter.parse({ infosnow: raw.infosnow.replaceAll('/state/2/1.svg', `/state/2/${n}.svg`) }, config).find((i) => i.source_name === 'Sternen')?.status;
    expect([1, 2, 3, 4].map(sternen)).toEqual(['open', 'closed', 'closed', 'unknown']);
  });

  it('gives no id to the number three routes share, nor to a piste without one', () => {
    expect(items.filter((i) => i.source_id === '12' || i.source_id === '0')).toEqual([]);
    expect(items.find((i) => i.source_name === 'FIS-Piste')?.source_id).toBe('2');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ infosnow: '<html></html>' }, config)).toThrow(/no lifts/);
    expect(() => adapter.parse({ infosnow: raw.infosnow.replace('<h1>Pisten', '<h1>') }, config)).toThrow(/no runs/);
  });
});
