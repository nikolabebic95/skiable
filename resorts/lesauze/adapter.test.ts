import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('lesauze');
const raw = loadFixtures('lesauze');

describe('lesauze adapter', () => {
  const items = adapter.parse(raw, config);
  const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

  it('counts each run once, although the page repeats it in its sector, and leaves out the zip line', () => {
    expect([count('run', 'open'), count('run')]).toEqual([24, 35]);
    expect([count('lift', 'open'), count('lift')]).toEqual([12, 20]);
  });

  it('reads the hours that stand inside the state', () => {
    expect(items.find((i) => i.source_name === 'TK Fours')).toMatchObject({ status: 'open', raw_status: 'Ouvert', hours: { opens: '09:10', closes: '16:35' } });
  });

  it('takes the time of the last update from the page', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-28T16:05:00');
  });

  it.each([
    ['Hors période', 'closed', 'out of season'],
    ['Arrêté', 'closed', 'stopped'],
    ['Prévision d’ouverture', 'closed', 'planned to open'],
    ['Something new', 'unknown', undefined],
  ])('reads "%s" as %s', (state, status, basis) => {
    const page = { official: raw.official.replace(/(TK Fours<\/b><span class="status">)Ouvert/, `$1${state}`) };
    const item = adapter.parse(page, config).find((i) => i.source_name === 'TK Fours');
    expect([item?.status, item?.basis]).toEqual([status, basis]);
  });

  it('refuses a page without the lifts', () => {
    expect(() => adapter.parse({ official: raw.official.replace('remontées mécaniques', '') }, config)).toThrow(/no lifts/);
  });
});
