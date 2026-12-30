import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
const cfg = loadResortConfig('arosalenzerheide');
const raw = loadFixtures('arosalenzerheide');
const items = adapter.parse(raw, cfg);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const count = (list: typeof items, status: string) => list.filter((i) => i.status === status).length;

it('reads the lifts and runs of both sides', () => {
  expect([...new Set(items.map((i) => i.sector))]).toEqual(['Arosa', 'Lenzerheide']);
  expect([lifts.length, count(lifts, 'open'), count(lifts, 'closed')]).toEqual([50, 48, 2]);
  expect([runs.length, count(runs, 'open'), count(runs, 'closed')]).toEqual([149, 96, 53]);
  // Its runs are repeated inside it, and the last descent isn't when it closes.
  expect(lifts[0]).toEqual({
    kind: 'lift', source_name: 'Weisshorn 1. Sektion', status: 'open', raw_status: 'open', sector: 'Arosa', hours: { opens: '08:20', closes: '16:20' },
  });
  expect(lifts.find((l) => l.source_name === 'Lantsch Lenz')).not.toHaveProperty('hours');
  expect(runs.find((r) => r.source_id === '1b')).toEqual({
    kind: 'run', source_name: 'Skibob Piste', source_id: '1b', status: 'closed', raw_status: 'closed', sector: 'Arosa',
  });
});

it('reads snow parks as runs and children\'s areas as lifts, Parpan as both', () => {
  const find = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.sector, i.status]);
  expect(find('Snowpark Tschuggen')).toEqual([['run', 'Arosa', 'closed']]);
  expect(find('Kinderland Auarara')).toEqual([['lift', 'Lenzerheide', 'open']]);
  expect(find('Kinderland Parpan')).toEqual([['lift', 'Lenzerheide', 'open'], ['run', 'Lenzerheide', 'open']]);
  const without = adapter.parse({ official: raw.official.replaceAll('funpark-', 'other-') }, cfg);
  expect(without).toHaveLength(183);
});

it('keeps the two runs numbered 46 apart', () => {
  expect(runs.filter((r) => r.source_id === '46' || r.source_name.startsWith('46')).map((r) => [r.source_id, r.source_name])).toEqual([
    [undefined, '46 Crestas'],
    [undefined, '46 Skischul-Piste'],
  ]);
});

it('shows a run in preparation as closed, and an unknown state never as open', () => {
  const preparing = adapter.parse({ official: raw.official.replaceAll('anlagen-status--open', 'anlagen-status--vorbereitung') }, cfg);
  expect(preparing[0].status).toBe('closed');
  const other = adapter.parse({ official: raw.official.replaceAll('anlagen-status--open', 'anlagen-status--other') }, cfg);
  expect(other[0].status).toBe('unknown');
  expect(count(other, 'open')).toBe(0);
});

it('reads when the page was last updated', () => {
  expect(adapter.sourceChangedAt?.(raw, cfg)).toBe('2026-12-28T16:35:00');
  expect(adapter.sourceChangedAt?.({ official: raw.official.replace('Last update', '') }, cfg)).toBeUndefined();
});

it('throws when a list is missing', () => {
  expect(() => adapter.parse({ official: '<p>maintenance</p>' }, cfg)).toThrow('no lifts');
  expect(() => adapter.parse({ official: raw.official.replace('slopes-2', 'slopes-3') }, cfg)).toThrow('no runs');
});
