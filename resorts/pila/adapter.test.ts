import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('pila');
const raw = loadFixtures('pila');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('pila adapter', () => {
  it("agrees with the page's own totals on 28 Dec 2026: 26 of 37 runs and 13 of 15 lifts open", () => {
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([26, 11]);
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([13, 2]);
    expect(find('Leissé')).toMatchObject({ kind: 'lift', status: 'open' });
    expect(find('Bellevue')).toMatchObject({ kind: 'run', source_id: '10', status: 'closed' });
    expect(find('Variante Lo Goil')?.source_id).toBe('19a');
  });

  it('gives links between slopes no number', () => {
    expect(find('Raccordo n. 2-3')).toMatchObject({ status: 'closed' });
    expect(items.filter((i) => /^(Raccordo|Skiweg)/.test(i.source_name)).map((i) => i.source_id)).toEqual(Array(5).fill(undefined));
  });

  it('calls a lift out of order closed and an unfamiliar state unknown', () => {
    const lift = (state: string) => find('Grimondet', adapter.parse({ status: raw.status.replace(/(14 - Grimondet[\s\S]*?)Chiuso/, `$1${state}`) }, config));
    expect(lift('Fuori servizio')).toMatchObject({ raw_status: 'Fuori servizio', status: 'closed' });
    expect(lift('Altro')).toMatchObject({ raw_status: 'Altro', status: 'unknown' });
  });

  it('reads the update time, day first', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T08:30:00');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
