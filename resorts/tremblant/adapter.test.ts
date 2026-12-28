import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('tremblant');
const raw = loadFixtures('tremblant');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('tremblant adapter', () => {
  it("accounts for the report's own totals: 28 of 103 trails and 12 of 15 lifts", () => {
    // The report counts the two partly open runs as open.
    expect([count('run', 'open'), count('run', 'unknown')]).toEqual([26, 2]);
    expect(find('Rigodon')).toMatchObject({ status: 'closed', basis: 'open for ski school only' });
    expect(count('run', 'open') + count('run', 'unknown')).toBe(28);
    expect(count('run')).toBe(103 + 12);
    expect([count('lift', 'open'), count('lift')]).toEqual([12, 15]);
  });

  it('leaves out the touring and snowshoe routes, so the run Johannsen keeps its plain name', () => {
    expect(items.some((i) => /Touring/.test(i.sector ?? ''))).toBe(false);
    expect(find('Johannsen')).toBeDefined();
  });

  it("doesn't take the runs' hours from the village's own lifts", () => {
    expect(find('Cabriolet')).toMatchObject({ status: 'open' });
    expect(adapter.hours(raw, config)).toEqual([{ opens: '08:30', closes: '15:30', from: '2026-12-28', to: '2026-12-28' }]);
  });
});
