import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('palisades');
const raw = loadFixtures('palisades');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('palisades adapter', () => {
  it("agrees with the report's own totals: 116 of 296 trails, without the 5 parks, and 19 of 39 lifts", () => {
    expect([count('run', 'open'), count('run')]).toEqual([116, 296 + 5]);
    expect([count('lift', 'open'), count('lift')]).toEqual([19, 39]);
  });

  it('tells the runs that share a name on the two mountains apart', () => {
    expect(find('Sun Bowl (Palisades Peak)')).toMatchObject({ status: 'open', sector: 'Palisades · Palisades Peak' });
    expect(find('Sun Bowl (Summit Peak)')).toMatchObject({ status: 'closed', sector: 'Alpine · Summit Peak' });
    expect(find('Sun Bowl')).toBeUndefined();
  });

  it("doesn't call a lift open or closed when the weather may stop it", () => {
    expect(find('Aerial Tram')).toMatchObject({ status: 'unknown', basis: 'may not open because of the weather' });
  });
});
