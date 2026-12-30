import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('ranggerkoepfl');
const items = adapter.parse(raw, loadResortConfig('ranggerkoepfl'));
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id ?? i.source_name);

describe('ranggerkoepfl adapter', () => {
  it('tells the ski routes 1 and 2 from the pistes 1 and 2', () => {
    expect(names('run', 'open').sort()).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(names('run', 'closed').sort()).toEqual(['7', 'Route 1', 'Route 2']);
    expect(names('lift', 'closed')).toEqual(['Tellerlift Egghof']);
  });

  it('reads when the resort last changed its report', () => {
    expect(adapter.sourceChangedAt!({ official: JSON.stringify({ ZULETZT_AKTUALISIERT: '29.12.2026 18:30' }) }, loadResortConfig('ranggerkoepfl'))).toBe('2026-12-29T18:30');
  });
});
