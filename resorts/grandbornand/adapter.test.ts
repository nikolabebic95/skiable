import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
const cfg = loadResortConfig('grandbornand');
const raw = loadFixtures('grandbornand');
const items = adapter.parse(raw, cfg);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

it('reads the runs and lifts of the four alpine sectors', () => {
  expect([...new Set(items.map((i) => i.sector))]).toEqual(['ALPIN ROSAY/LACHAT', 'ALPIN JOYERE', 'ALPIN CHINAILLON', 'ALPIN MAROLY']);
  expect([runs.length, runs.filter((r) => r.status === 'open').length]).toEqual([49, 43]);
  expect(lifts).toHaveLength(24);
  expect(lifts.filter((l) => l.status === 'closed').map((l) => l.source_name)).toEqual(['CHATILLON', 'ARCES', 'COMBES']);
  expect(lifts[0]).toEqual({
    kind: 'lift', source_name: 'ROSAY', status: 'open', raw_status: 'Ouverte', sector: 'ALPIN ROSAY/LACHAT', hours: { opens: '08:45', closes: '16:45' },
  });
});

it('never shows a run being prepared, or an unknown state, as open', () => {
  const withState = (s: string) => adapter.parse({ official: raw.official.replaceAll('class="status open"', `class="status ${s}"`) }, cfg);
  expect(withState('prepare')[0]).toMatchObject({ status: 'closed', basis: 'being prepared to open' });
  expect(withState('autre')[0].status).toBe('unknown');
});

it('reads when the page was last updated', () => {
  expect(adapter.sourceChangedAt?.(raw, cfg)).toBe('2026-12-28T15:40:00');
  expect(adapter.sourceChangedAt?.({ official: raw.official.replace('28 décembre', '3 février') }, cfg)).toBe('2026-02-03T15:40:00');
  expect(adapter.sourceChangedAt?.({ official: raw.official.replace('15:40', '') }, cfg)).toBeUndefined();
});

it('throws when the list is missing', () => {
  expect(() => adapter.parse({ official: '<p>maintenance</p>' }, cfg)).toThrow('no runs');
});
