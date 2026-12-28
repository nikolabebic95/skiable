import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('montsainteanne');
const items = adapter.parse(raw);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, name: string, list = items) => list.find((i) => i.kind === kind && i.source_name === name);

describe('montsainteanne adapter', () => {
  it('counts the lifts and the runs on all three sides', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([5, 66, 0]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift', 'unknown')]).toEqual([4, 5, 0]);
    expect(new Set(items.filter((i) => i.kind === 'run').map((i) => i.sector))).toEqual(new Set(['Versant sud', 'Versant nord', 'Versant ouest']));
    expect(find('run', "L'Oie Blanche (Pente école)")?.status).toBe('open');
    expect(adapter.sourceChangedAt(raw)).toBe('2026-12-28T09:19:00');
  });

  it('reads a run that is only open for night skiing as open', () => {
    const [before, night] = raw.official.split("getElementById('trails-night-element-msa')");
    const name = /trail-name-list">([^<\\]+)<\/div><div class="trail-open"><img src="\/images\/closed/.exec(night)![1];
    expect(find('run', name)?.status).toBe('closed');
    const lit = night.replace(`${name}</div><div class="trail-open"><img src="/images/closed`, `${name}</div><div class="trail-open"><img src="/images/open`);
    expect(find('run', name, adapter.parse({ official: `${before}getElementById('trails-night-element-msa')${lit}` }))?.status).toBe('open');
  });

  it("reads the calendar and the day's early closings", () => {
    const hours = adapter.hours(raw);
    const day = { from: '2026-12-28', to: '2026-12-28', opens: '08:30' };
    expect(hours).toContainEqual({ ...day, closes: '16:00' });
    expect(hours).toContainEqual({ ...day, closes: '15:00', item: "L'Express du Nord" });
    expect(hours).toContainEqual({ ...day, closes: '15:30', item: 'Le Mille-Pattes' });
    expect(hours.some((h) => h.from === '2026-12-01')).toBe(false); // "Fermé"
    expect(adapter.hours({ official: raw.official })).toEqual([]);
  });

  it('fails when a list is missing', () => {
    expect(() => adapter.parse({ official: raw.official.replace('trails-west-day-element-msa', 'x') })).toThrow('trails-west-day-element-msa');
  });
});
