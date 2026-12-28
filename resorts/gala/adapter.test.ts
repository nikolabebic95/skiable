import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('gala');
const config = loadResortConfig('gala');
const items = adapter.parse(raw, config, undefined, '2026-12-28');

describe('gala adapter', () => {
  it('reads every lift and run with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('lift'), count('lift', 'open'), count('run'), count('run', 'open')]).toEqual([6, 4, 15, 4]);
    const status = (name: string) => items.find((i) => i.source_name === name)?.status;
    expect(['Valsfjell', 'Blåbærfjell hovedbakke'].map(status)).toEqual(['open', 'open']);
    expect(['Valsfjell svart'].map(status)).toEqual(['closed']);
  });

  it('reads the hours of the day', () => {
    expect(adapter.hours(raw, config, '2026-12-28')).toEqual([{ opens: '10:00', closes: '16:00', from: '2026-12-28', to: '2026-12-28' }]);
  });
});
