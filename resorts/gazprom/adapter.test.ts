import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('gazprom');
const raw = loadFixtures('gazprom');
const items = adapter.parse(raw, config);
const find = (kind: string, name: string) => items.find((i) => i.kind === kind && i.source_name === name)!;

describe('gazprom adapter', () => {
  it("reads the skiers' lifts and every run by its mark", () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(17);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(39);
    expect(items.filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual(['A/A1', 'K1', 'K2']);
    expect(find('run', '12.1')).toMatchObject({ status: 'closed', sector: 'Alpika' });
    expect(find('run', 'F5 верх')).toMatchObject({ status: 'closed', sector: 'Laura' });
  });

  it('gives no state for a mark it does not know', () => {
    const odd = adapter.parse({ ...raw, lifts: raw.lifts.replace('roads__checkbox checked', 'roads__checkbox paused') }, config);
    expect(odd.find((i) => i.source_name === 'A/A1')!.status).toBe('unknown');
  });

  it('reads the ride down, the break before the evening, and rows without hours', () => {
    expect(find('lift', 'A/A1').hours).toEqual({ opens: '09:00', closes: '22:50', last_ascent: '22:30' });
    expect(find('lift', 'C1').hours).toEqual({ opens: '08:30', closes: '23:15', note: 'closed 16:30–18:00' });
    expect(find('run', 'B2').hours).toEqual({ opens: '08:30', closes: '23:00', note: 'closed 16:15–18:00' });
    expect(find('lift', 'A3').hours).toBeUndefined();
    expect(find('run', 'G4').hours).toBeUndefined();
  });

  it('refuses a page without states', () => {
    expect(() => adapter.parse({ ...raw, trails: '<p>Технические работы</p>' }, config)).toThrow('gazprom: no trails');
  });
});
