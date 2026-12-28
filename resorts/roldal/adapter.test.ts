import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('roldal');
const config = loadResortConfig('roldal');
const items = adapter.parse(raw, config, undefined, '2026-12-28');

describe('roldal adapter', () => {
  it('reads every lift and run with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('lift'), count('lift', 'open'), count('run'), count('run', 'open')]).toEqual([6, 2, 18, 4]);
    const status = (name: string) => items.find((i) => i.source_name === name)?.status;
    expect(['Røldal 1', 'Løype 6 - Gamleveien'].map(status)).toEqual(['open', 'open']);
    expect(['Fjellheisen', 'Løype 13 - Nutheisløypa'].map(status)).toEqual(['closed', 'closed']);
  });

  it('reads the hours of the day', () => {
    expect(adapter.hours(raw, config, '2026-12-28')).toEqual([{ opens: '10:00', closes: '15:30', from: '2026-12-28', to: '2026-12-28' }]);
  });
});
