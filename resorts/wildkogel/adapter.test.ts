import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('wildkogel');
const raw = loadFixtures('wildkogel');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const names = (list: typeof items, status: string) => list.filter((i) => i.status === status).map((i) => i.source_id ?? i.source_name).sort();

describe('wildkogel adapter', () => {
  it('reads the lifts and pistes', () => {
    expect(lifts).toHaveLength(20);
    expect(runs).toHaveLength(34);
    expect(lifts.find((l) => l.source_id === 'V')).toMatchObject({ status: 'open' });
    expect(items.every((i) => i.source_id && i.source_name)).toBe(true);
  });

  it('adds the difficulty to numbers that several pistes share', () => {
    expect(runs.filter((r) => /^2( |$)/.test(r.source_id!)).map((r) => r.source_id).sort()).toEqual(['2 leicht', '2 mittel', '2 schwer']);
    expect(new Set(runs.map((r) => r.source_id)).size).toBe(runs.length);
  });

  it('maps states', () => {
    expect(names(lifts, 'open')).toHaveLength(20);
    expect(names(runs, 'closed')).toEqual(['15', '18', '19', '1b']);
    const odd = adapter.parse({ official: raw.official.replace('data-state="open"', 'data-state="maintenance"') }, config);
    expect(names(odd, 'unknown')).toHaveLength(1);
  });

  it('reads when the page was last updated', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T11:45:00');
    expect(adapter.sourceChangedAt!({ official: '<p></p>' }, config)).toBeUndefined();
  });

  it('reads the page the same with Windows line endings', () => {
    expect(adapter.parse({ official: raw.official.replace(/\r?\n/g, '\r\n') }, config)).toEqual(items);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow(/expected both/);
  });
});
