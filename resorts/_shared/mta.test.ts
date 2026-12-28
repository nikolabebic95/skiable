import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { mtaAdapter } from './mta.ts';

const config = loadResortConfig('gudauri');
const lift = { assetId: 'l1', name: 'SOLIKO', type: 'lift', area: null, effectiveStatus: 'OPEN' };
const trail = { assetId: 't1', name: 'Soliko 1 ', type: 'trail', area: null, effectiveStatus: 'CLOSED', reason: 'OUTSIDE_OPERATING_HOURS' };
const page = (assets: object[], state = 'ready') => {
  const resorts = [{ slug: 'gudauri-kobi', operationalInventory: { state, generatedAt: '2026-12-28T08:00:00Z', assets } }];
  const text = `1:{"resorts":{"title":"Resorts"}}\n2:["$","main",null,{"resorts":${JSON.stringify(resorts)}}]\n`;
  return { mta: `<script>self.__next_f.push([1,${JSON.stringify(text)}])</script>` };
};
const { parse, sourceChangedAt } = mtaAdapter({ resort: 'gudauri-kobi' });

describe('mta adapter', () => {
  it('reads states, and leaves lifts that await confirmation or are delayed unknown', () => {
    const waiting = { ...lift, assetId: 'l2', effectiveStatus: 'PENDING_CONFIRMATION' };
    const delayed = { ...lift, assetId: 'l3', effectiveStatus: 'DISRUPTED' };
    expect(parse(page([lift, trail, waiting, delayed]), config).map((i) => [i.kind, i.source_name, i.status])).toEqual([
      ['lift', 'SOLIKO', 'open'],
      ['run', 'Soliko 1', 'closed'],
      ['lift', 'SOLIKO', 'unknown'],
      ['lift', 'SOLIKO', 'unknown'],
    ]);
  });

  it("gives today's hours in local time and leaves out another day's", () => {
    const today = { ...lift, operatingFrom: '2026-12-28T06:00:00Z', operatingTo: '2026-12-28T13:00:00Z' };
    const tomorrow = { ...trail, operatingFrom: '2026-12-29T06:00:00Z', operatingTo: '2026-12-29T13:00:00Z' };
    const [a, b] = parse(page([today, tomorrow]), config);
    expect(a!.hours).toEqual({ opens: '10:00', closes: '17:00' });
    expect(b!.hours).toBeUndefined();
  });

  it('dates the status by the latest check', () => {
    const raw = page([{ ...lift, lastVerifiedAt: '2026-12-28T06:10:00Z' }, { ...trail, lastVerifiedAt: '2026-12-28T07:20:00Z' }]);
    expect(sourceChangedAt!(raw, config)).toBe('2026-12-28T07:20:00Z');
  });

  it('fails on a status it does not know, on missing data and when all runs are gone', () => {
    expect(() => parse(page([lift, { ...trail, effectiveStatus: 'NEW' }]), config)).toThrow('NEW');
    expect(() => parse(page([lift, trail], 'error'), config)).toThrow('error');
    expect(() => parse(page([lift]), config)).toThrow('no trails');
    expect(() => parse({ mta: '<html></html>' }, config)).toThrow();
  });

  it('splits Mestia into its two ski areas', () => {
    const lifts = (area: string) =>
      mtaAdapter({ resort: 'mestia', area })
        .parse(loadFixtures('hatsvali'), loadResortConfig('hatsvali'))
        .filter((i) => i.kind === 'lift')
        .map((i) => i.source_name)
        .sort();
    expect(lifts('hatsvali')).toEqual(['BEGINER', 'HATSVALI', 'SLALOM', 'ZURULDI']);
    expect(lifts('tetnuldi')).toEqual(['BORIS KAKHIANI', 'CHVABIANI', 'GOJI ZUREBIANI', 'JUMBER KAKHIANI', 'Tsaldashi']);
  });
});
