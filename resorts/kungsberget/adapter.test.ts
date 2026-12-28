import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import adapter from './adapter.ts';

const config = loadResortConfig('kungsberget');
const raw = loadFixtures('kungsberget');
const items = adapter.parse(raw, config);
const find = (name: string) => items.find((i) => i.source_name === name);
const count = (kind: string) => {
  const list = items.filter((i) => i.kind === kind);
  return [list.filter((i) => i.status === 'open').length, list.length];
};

// The page of the evening of 2026-12-28.
describe('kungsberget adapter', () => {
  it("counts the lifts and the numbered runs as the page's own totals do", () => {
    expect(count('lift')).toEqual([11, 15]);
    const runs = items.filter((i) => i.kind === 'run' && Number(i.source_id) < 30);
    expect([runs.filter((i) => i.status === 'open').length, runs.length]).toEqual([13, 24]);
  });

  it('reads numbers, states and hours', () => {
    expect(find('Mittbacken')).toMatchObject({ kind: 'run', source_id: '3', status: 'open' });
    expect(find('Skidskolebacken')).toMatchObject({ source_id: '7', status: 'open', hours: { opens: '09:00', closes: '18:00' } });
    expect(find('F1. Västliften ankare')?.status).toBe('open');
    expect(find('F2. Västliften knapp')?.status).toBe('closed');
  });
});
