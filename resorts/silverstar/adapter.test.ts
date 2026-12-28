import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('silverstar');
const raw = loadFixtures('silverstar');
const items = adapter.parse(raw, config);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, name: string, list = items) => list.find((i) => i.kind === kind && i.source_name === name);

describe('silverstar adapter', () => {
  it('counts the winter lifts and the alpine runs', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([136, 2, 0]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift', 'unknown')]).toEqual([9, 1, 0]);
    expect(find('run', 'Spirit Bowl')?.status).toBe('closed');
    expect(find('run', 'Criss Cross (Multi-Use)')).toBeUndefined(); // nordic, snowshoe and fat bike trails
  });

  it('reads the hours, without the ones that also have night skiing', () => {
    expect(find('lift', 'Putnam Express')?.hours).toEqual({ opens: '09:30', closes: '15:30' });
    expect(find('lift', 'Silver Queen')?.hours).toBeUndefined();
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '16:00' }]);
  });
});
