import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import adapter from './adapter.ts';

const config = loadResortConfig('skimoreoslo');
const raw = loadFixtures('skimoreoslo');
const items = adapter.parse(raw, config);
const find = (name: string) => items.find((i) => i.source_name === name);
const count = (kind: string) => {
  const list = items.filter((i) => i.kind === kind);
  return [list.filter((i) => i.status === 'open').length, list.length];
};

// The page of the evening of 2026-12-28.
describe('skimoreoslo adapter', () => {
  it("counts the same open lifts and runs as the page's own totals", () => {
    expect(count('lift')).toEqual([6, 8]);
    expect(count('run')).toEqual([14, 21]);
  });

  it("keeps a run's number in its name, since the map has other numbers", () => {
    expect(find('02 Tryvannskleiva')).toEqual({ kind: 'run', source_name: '02 Tryvannskleiva', status: 'closed', raw_status: 'Stengt' });
    expect(find('04 Hyttlibakken')?.status).toBe('open');
    expect(find('04 Rødparken')?.status).toBe('open');
  });

  it("takes today's hours, and none from a page of another day", () => {
    expect(adapter.hours!(raw, config, '2026-12-28')).toEqual([{ from: '2026-12-28', to: '2026-12-28', opens: '09:00', closes: '17:00' }]);
    expect(adapter.hours!(raw, config, '2026-12-29')).toEqual([]);
    expect(adapter.hours!({ official: raw.official }, config, '2026-12-28')).toEqual([]);
  });

  it('does not guess a state it does not know', () => {
    const changed = { official: raw.official.replace('</i>Åpen', '</i>Venter') };
    expect(adapter.parse(changed, config)[0]).toMatchObject({ source_name: 'A Tryvann Ekspress', status: 'unknown', raw_status: 'Venter' });
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/skimoreoslo/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
