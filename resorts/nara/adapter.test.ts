import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('nara');
const raw = loadFixtures('nara');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

describe('nara adapter', () => {
  it('reads the lifts from the snow report', () => {
    expect(names('lift', 'open')).toEqual(['Leontica - Cancori', 'Cancori - Pian Nara']);
    expect(names('lift', 'closed')).toEqual(['Manovia', 'Fontanell', 'Lagunc', 'Alpe di Nara 2000']);
  });

  it("reads the runs from the resort's page, without the toboggan run", () => {
    const runs = items.filter((i) => i.kind === 'run');
    expect(runs.map((i) => `${i.source_id} ${i.source_name}`)).toEqual(['1 Pian Nara', '2 Motto Crostell', '3 Bosco Nero', '4 Caslett', '5 Foppa', '6 Pian Di', '7 Monti', '8 Sci Lift 2000', '9 Competizione']);
    expect(runs.every((i) => i.status === 'closed')).toBe(true);
    const first = (state: string) => adapter.parse({ ...raw, official: raw.official.replace('CHIUSA', state) }, config).find((i) => i.kind === 'run')!.status;
    expect(first('APERTA')).toBe('open');
    expect(first('PARZIALE')).toBe('unknown');
  });

  it('reads the time of the snow report', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T04:04:00');
  });

  it('fails when either part is missing', () => {
    expect(() => adapter.parse({ ...raw, report: 'Station liefert keine aktuellen Daten!' }, config)).toThrow('no lifts');
    expect(() => adapter.parse({ ...raw, official: '<html></html>' }, config)).toThrow('no runs');
    expect(() => adapter.parse({ official: raw.official }, config)).toThrow('missing "report"');
  });
});
