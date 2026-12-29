import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
const cfg = loadResortConfig('tignes-valdisere');
const raw = loadFixtures('tignes-valdisere');
const items = adapter.parse(raw, cfg);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

it('reads the alpine runs and the lifts of both resorts', () => {
  expect([runs.length, runs.filter((r) => r.status === 'open').length]).toEqual([164, 148]);
  expect([lifts.length, lifts.filter((l) => l.status === 'open').length]).toEqual([72, 68]);
  expect(lifts[0]).toEqual({
    kind: 'lift', source_name: 'FUNICULAIRE', status: 'open', raw_status: 'Ouvert', sector: 'GRANDE MOTTE', hours: { opens: '09:00', closes: '16:00' },
  });
});

it('leaves out the lifts for walkers and the fun zones, but not the parks and stadiums', () => {
  expect(raw.official).toContain('REMONTEES PIETONS');
  expect(items.some((i) => i.sector === 'REMONTEES PIETONS')).toBe(false);
  expect(raw.official).toContain('VILLAGE PERDU - Zone ludique');
  expect(runs.some((r) => r.source_name === 'VILLAGE PERDU')).toBe(false);
  const names = ['SNOWPARK', 'BOARDER CROSS', 'STADE G.BONNEVIE', 'STADE LEGETTAZ'];
  expect(runs.filter((r) => names.includes(r.source_name)).map((r) => r.source_name)).toEqual(names);
});

it('never shows a planned, stopped or unknown state as open', () => {
  expect(runs.find((r) => r.source_name === 'RAYE')).toMatchObject({ status: 'closed', basis: 'expected to open' });
  expect(lifts.find((l) => l.source_name === 'TS ROGONEY')).toMatchObject({ status: 'closed', basis: 'stopped' });
  const other = adapter.parse({ official: raw.official.replaceAll('datas__detail-status ouvert', 'datas__detail-status autre') }, cfg);
  expect(other.filter((i) => i.status === 'open')).toEqual([]);
  expect(other[0].status).toBe('unknown');
});

it('tells the two runs named SIGNAL apart', () => {
  expect(items.filter((i) => i.source_id).map((i) => i.source_id)).toEqual(['SIGNAL (PALET)', 'SIGNAL (FORNET/ISERAN)']);
});

it('throws when the response has no list', () => {
  expect(() => adapter.parse({ official: '{"success":false}' }, cfg)).toThrow('no list');
});
