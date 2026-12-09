import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('valgardena');
const raw = loadFixtures('valgardena');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('valgardena adapter', () => {
  it('parses every run and only Val Gardena / Alpe di Siusi lifts from the all-valleys lift page', () => {
    expect(runs).toHaveLength(189);
    expect(lifts).toHaveLength(74);
    expect(new Set(lifts.map((l) => l.sector)).size).toBe(8);
    expect(items.find((i) => /Skibus|Porta Vescovo|Belvedere/.test(i.source_name))).toBeUndefined();
    expect(items.every((i) => i.status !== 'unknown' && !i.source_id)).toBe(true);
  });

  it('maps known items with their sector', () => {
    expect(runs.find((r) => r.source_name === 'Biancaneve')).toMatchObject({ status: 'open', sector: 'Selva - Dantercepies' });
    expect(lifts.find((l) => l.source_name === 'Dantercepies I')).toMatchObject({ status: 'open', raw_status: 'no. 30; icon-check text-success' });
    expect(lifts.filter((l) => l.source_name === 'Panorama').map((l) => l.sector)).toEqual(['Selva - Dantercepies', 'Alpe di Siusi']);
    expect(runs.filter((r) => r.status === 'closed')).toHaveLength(29);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ slopes: raw.slopes }, config)).toThrow(/valgardena: missing "lifts"/);
    expect(() => adapter.parse({ slopes: '<div class="row"></div>', lifts: raw.lifts }, config)).toThrow(/0 runs/);
    expect(() => adapter.parse({ slopes: raw.slopes, lifts: '<div class="row row-caption">Arabba</div>' }, config)).toThrow(/not found/);
  });
});

describe('valgardena hours', () => {
  const hc = loadResortConfig('valgardena');
  const hraw = loadFixtures('valgardena');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads lift hours from the openingtimes data', () => {
    expect(hitems.find((i) => i.kind === 'lift' && i.source_name === 'Val')?.hours).toEqual({ opens: '08:30', closes: '16:30' });
    expect(withHours('lift')).toBe(73);
  });
});
