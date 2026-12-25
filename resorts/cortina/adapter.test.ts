import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const config = loadResortConfig('cortina');
const raw = loadFixtures('cortina');
const items = adapter.parse(raw, config);
const find = (key: string) => items.find((i) => itemKey(i) === key);

/** The fixture with one item changed. */
function withItem(title: string, change: object) {
  const data = JSON.parse(raw.dss);
  Object.assign(data.Items.find((i: Record<string, unknown>) => i['Detail.en.Title'] === title), change);
  return adapter.parse({ dss: JSON.stringify(data) }, config);
}

describe('cortina adapter', () => {
  it("reads the state of every run and lift from Open Data Hub's Dolomiti Superski data", () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([85, 40, 35, 20]);
    expect(find('run:60')).toMatchObject({ source_name: 'Faloria Normale', status: 'open', sector: 'Faloria' });
    expect(find('lift:1')).toMatchObject({ source_name: 'Falzarego - Lagazuoi', status: 'closed', hours: { opens: '09:00', closes: '16:30' } });
  });

  it('keeps items with the same number or English name apart', () => {
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
    expect(find('run:48 Canalini 1')).toBeDefined();
    expect(find('run:44')?.source_name).toBe('Stries');
    expect(find('run:45')?.source_name).toBe('Skiweg Rumerlo');
    expect(find('lift:26')?.source_name).toBe('Col Drusciè - Ra valles');
  });

  it("leaves out items Dolomiti Superski dropped, and links that aren't on its slope list", () => {
    expect(items.some((i) => i.source_name === 'Col Drusciè /Ra Valles' || i.source_name === 'Scoiattoli bassa')).toBe(false);
  });

  it('gives summer-only lifts no hours in winter', () => {
    expect(find('lift:27')).toMatchObject({ source_name: 'Ra Valles/Cima Tofana', status: 'closed' });
    expect(find('lift:27')?.hours).toBeUndefined();
  });

  it('reports a missing state as unknown, not closed', () => {
    expect(withItem('Faloria Normale', { IsOpen: null }).find((i) => i.source_name === 'Faloria Normale')?.status).toBe('unknown');
  });

  it('throws on a missing, cut-off or empty response', () => {
    const data = JSON.parse(raw.dss);
    expect(() => adapter.parse({}, config)).toThrow(/cortina: missing/);
    expect(() => adapter.parse({ dss: JSON.stringify({ ...data, Items: data.Items.slice(1) }) }, config)).toThrow(/124 of 125/);
    expect(() => adapter.parse({ dss: '{"TotalResults":0,"Items":[]}' }, config)).toThrow(/no runs/);
  });
});
