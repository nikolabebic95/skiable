import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('andermatt');
const raw = loadFixtures('andermatt');
const items = adapter.parse(raw, config);

describe('andermatt adapter', () => {
  it('reads the open lifts and pistes of each area on 28 Dec 2026', () => {
    const open = (kind: string) =>
      Object.fromEntries([...new Set(items.map((i) => i.sector))].map((s) => {
        const all = items.filter((i) => i.kind === kind && i.sector === s);
        return [s, `${all.filter((i) => i.status === 'open').length}/${all.length}`];
      }));
    expect(open('lift')).toEqual({ Gemsstock: '4/4', 'Andermatt-Oberalppass': '6/6', 'Oberalppass-Dieni': '6/6', Sedrun: '6/7', Disentis: '7/8' });
    expect(open('run')).toEqual({ Gemsstock: '17/17', 'Andermatt-Oberalppass': '28/30', 'Oberalppass-Dieni': '11/14', Sedrun: '1/2', Disentis: '9/20' });
  });

  it('reads the number from the name, and the hours of lifts only', () => {
    expect(items.find((i) => i.source_name === '14 Gurschen-Bahn')).toMatchObject({ source_id: '14', hours: { opens: '08:30', closes: '16:30' } });
    expect(items.find((i) => i.source_name === 'Zauberteppich Druni KidsArena')?.source_id).toBeUndefined();
    expect(items.filter((i) => i.kind === 'run' && i.hours)).toEqual([]);
  });

  it('reads each state by its code', () => {
    const first = (code: number) =>
      adapter.parse({ ...raw, 'anlagen-gemsstock': raw['anlagen-gemsstock'].replace('status-2', `status-${code}`) }, config)[0].status;
    expect([0, 1, 2, 3, 9].map(first)).toEqual(['closed', 'closed', 'open', 'closed', 'unknown']);
  });

  it('throws on a missing or unrecognised page', () => {
    expect(() => adapter.parse({ ...raw, 'pisten-sedrun': '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
