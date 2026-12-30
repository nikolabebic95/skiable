import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sanbernardo');
const raw = loadFixtures('sanbernardo');
const items = adapter.parse(raw, config);
const count = (sector: string, kind: string, status: string) =>
  items.filter((i) => i.sector === sector && i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

/** The fixture with one item's state changed. */
function withState(name: string, state: string) {
  const status = raw.status.replace(new RegExp(`(\\\\"name\\\\":\\\\"${name}\\\\",\\\\"openingStatus\\\\":\\\\")[a-z-]+`), `$1${state}`);
  expect(status).not.toBe(raw.status);
  return adapter.parse({ status }, config);
}

describe('sanbernardo adapter', () => {
  it('reads both sides, on 28 Dec 2026', () => {
    expect([count('La Rosière', 'lift', 'open'), count('La Rosière', 'lift', 'closed')]).toEqual([20, 0]);
    expect([count('La Rosière', 'run', 'open'), count('La Rosière', 'run', 'closed')]).toEqual([42, 2]);
    expect([count('La Thuile', 'lift', 'open'), count('La Thuile', 'lift', 'closed')]).toEqual([16, 2]);
    expect(find('FONTAINE FROIDE')).toMatchObject({ kind: 'run', status: 'closed' });
    expect(find('FORT')).toMatchObject({ kind: 'lift', status: 'open', hours: { opens: '09:10', closes: '16:25' } });
  });

  it('uses the piste number as id only when one item has it', () => {
    expect(find('COLLET')).toMatchObject({ source_id: '24A', status: 'open' });
    expect(find('CHALET')?.source_id).toBe('15');
    expect(find('7 SAN BERNARDO ALTA')?.source_id).toBeUndefined();
    expect(find('2800')?.source_id).toBeUndefined();
  });

  it('keeps the state of parts that are one way on the map while one is open', () => {
    expect([find('6 - LA NOUVA')?.status, find('6 LA NOUVA BASSA')?.status].sort()).toEqual(['closed', 'open']);
    expect([find('7 SAN BERNARDO ALTA')?.status, find('7 SAN BERNARDO BASSA')?.status]).toEqual(['open', 'open']);
    const changed = withState('7 SAN BERNARDO BASSA', 'closed');
    expect([find('7 SAN BERNARDO ALTA', changed)?.status, find('7 SAN BERNARDO BASSA', changed)?.status]).toEqual(['open', 'closed']);
    const papillon = withState('PAPILLON', 'closed');
    expect([find('PAPILLON', papillon)?.status, find('PERDRIX', papillon)?.status]).toEqual(['closed', 'open']);
    expect([find('25 BELVEDERE ALTA')?.status, find('25 BELVEDERE BASSA')?.status]).toEqual(['open', 'closed']);
  });

  it('calls the two Bellecombe 1 lifts unknown when they disagree', () => {
    const twins = (from: typeof items) => from.filter((i) => i.source_name.startsWith('BELLECOMBE 1')).map((i) => i.status);
    expect(twins(items)).toEqual(['open', 'open']);
    expect(twins(withState('TK BELLECOMBE 1', 'closed'))).toEqual(['unknown', 'unknown']);
  });

  it('calls partly open and unfamiliar states unknown, and a stopped lift closed', () => {
    expect(find('MARCASSIN')).toMatchObject({ raw_status: 'partially-open', status: 'unknown' });
    expect(find('COMBE', withState('COMBE', 'something-new'))?.status).toBe('unknown');
    expect(find('FORT', withState('TSD FORT', 'momentary-stop'))).toMatchObject({ status: 'closed', basis: 'on hold' });
  });

  it('gives no hours for what is out of season', () => {
    expect(find('MAISON BLANCHE')).toMatchObject({ kind: 'lift', status: 'closed' });
    expect(find('MAISON BLANCHE')?.hours).toBeUndefined();
  });

  it('takes the last change of the side that changed longest ago', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T08:57:06.000Z');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({ status: raw.status.replace('\\"lathuile\\":', '\\"other\\":') }, config)).toThrow(/lathuile/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
