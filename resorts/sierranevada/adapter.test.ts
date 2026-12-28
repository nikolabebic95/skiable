import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

const config = loadResortConfig('sierranevada');
const { parse, sourceChangedAt }: StatusAdapter = adapter;
const raw = loadFixtures('sierranevada');
const items = parse(raw, config);
const feed = (...reports: unknown[]) => ({ official: JSON.stringify({ Partes: reports }) });
const report = (Name: string, estado: string, hora = '14:03:05') => ({
  Name,
  Parte: {
    partenieve: {
      general: { fecha: '28/12/2026', hora },
      remontes: { '@abiertos': '21', tcborreguiles: { '@nombre': 'Tc. Borreguiles', '#text': 'True' } },
      pistas: {
        paginas: {
          pagina: { zona: { '@nombre': 'Borreguiles', zorro: { '@nombre': 'Zorro', '@estado': 'True' }, rebeco: { '@nombre': 'Rebeco', '@estado': estado, rebeco1: { '@nombre': 'Rebeco 1', '#text': 'True' } } } },
        },
      },
    },
  },
});

describe('sierranevada adapter', () => {
  it('has as many open as the totals in the report', () => {
    const open = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'open').length;
    expect([open('run'), open('lift')]).toEqual([15, 11]);
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it("reads today's report, not the forecast, and no stretches of runs", () => {
    const items = parse(feed(report('Previsión', 'True'), report('Hoy', 'False')), config);
    expect(items.map((i) => [i.source_name, i.sector, i.status])).toEqual([
      ['Tc. Borreguiles', undefined, 'open'],
      ['Zorro', 'Borreguiles', 'open'],
      ['Rebeco', 'Borreguiles', 'closed'],
    ]);
    expect(() => parse(feed(report('Previsión', 'True')), config)).toThrow(/no report for today/);
  });

  it.each([
    ['Parcial', 'open', 'partly open'],
    ['Prevision', 'closed', 'expected to open'],
    ['Nuevo', 'unknown', undefined],
  ])('reads %s as %s', (estado, status, basis) => {
    const run = parse(feed(report('Hoy', estado)), config)[2];
    expect([run.status, run.basis]).toEqual([status, basis]);
  });

  it('reads the update time, also with a one-digit hour', () => {
    expect(sourceChangedAt?.(raw, config)).toBe('2026-12-28T14:03:05');
    expect(sourceChangedAt?.(feed(report('Hoy', 'True', '7:58:24')), config)).toBe('2026-12-28T07:58:24');
  });
});
