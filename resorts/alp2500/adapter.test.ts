import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { RawResponses } from '../../scripts/lib/types.ts';

const config = loadResortConfig('alp2500');
const raw = loadFixtures('alp2500');
const items = adapter.parse(raw, config);
const masella = (change: (page: string) => string): RawResponses => ({ ...raw, masella: change(raw.masella) });
const status = (id: string, from = items) => from.find((i) => `${i.kind}:${i.source_id}` === id)?.status;
const open = (sector: string, kind: string) => items.filter((i) => i.sector === sector && i.kind === kind && i.status === 'open').length;

describe('alp2500 adapter', () => {
  it('reads as many open runs and lifts as both reports state', () => {
    expect([open('La Molina', 'run'), open('La Molina', 'lift')]).toEqual([17, 8]);
    expect([open('Masella', 'run'), open('Masella', 'lift')]).toEqual([27, 10]);
  });

  it('keeps runs with the same name apart', () => {
    expect(status('run:lamolina:llac')).toBe('closed');
    expect(status('run:masella:llac')).toBe('open');
  });

  it("closes what Masella doesn't name, and says for which day", () => {
    expect(items.find((i) => i.source_id === 'masella:feixa')).toMatchObject({ status: 'closed', basis: 'as announced for 29 December' });
    expect(status('lift:masella:pia express')).toBe('closed');
  });

  it('reads the day of a report for today, which has only the date', () => {
    const today = adapter.parse(masella((p) => p.replace('Previsió pel Dimarts', 'Dimarts')), config);
    expect(today.find((i) => i.source_id === 'masella:feixa')?.basis).toBe('as announced for 29 December');
  });

  it("doesn't close anything in Masella when names are missing", () => {
    const less = adapter.parse(masella((p) => p.replace('27 pistes', '28 pistes')), config);
    expect(status('run:masella:feixa', less)).toBe('unknown');
    expect(status('run:masella:cova', less)).toBe('open');
    expect(status('lift:masella:pia express', less)).toBe('closed');
  });

  it('is unsure only about runs that a new name could mean', () => {
    const renamed = adapter.parse(masella((p) => p.replace('>la cova<', '>la feixa superior<')), config);
    expect(status('run:masella:feixa superior', renamed)).toBe('open');
    expect(status('run:masella:feixa', renamed)).toBe('unknown');
    expect(status('run:masella:cova', renamed)).toBe('closed');
  });

  it("fails when Masella's totals are gone", () => {
    expect(() => adapter.parse(masella((p) => p.replace('27 pistes obertes', '')), config)).toThrow(/how many/);
  });

  it('reads the lift hours for the announced day', () => {
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:00', closes: '16:30', from: '2026-12-29', to: '2026-12-29', sector: 'Masella' }]);
  });

  it('dates the report by the older of the two', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T08:00');
    expect(adapter.sourceChangedAt!(masella((p) => p.replace('29 de Desembre', "2 d'Abril")), config)).toBe('2026-04-02T00:00');
  });
});
