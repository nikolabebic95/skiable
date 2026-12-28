import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('hlidarfjall');
const items = adapter.parse(raw);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

// The page of the evening of 2026-12-28.
describe('hlidarfjall adapter', () => {
  it('reads the lifts and runs', () => {
    expect(names('lift', 'open')).toEqual(['Auður', 'Fjarki', 'Hólabraut', 'Töfrateppi']);
    expect(names('lift', 'closed')).toHaveLength(4);
    expect(names('run', 'open')).toEqual(['Andrés', 'Hólabraut', 'Rennslið', 'Töfrateppi']);
    expect(names('run', 'closed')).toHaveLength(19);
  });

  it('counts an icon it does not know as unknown', () => {
    const official = raw.official.replace('open.png" /> Auður', 'wind.png" /> Auður');
    expect(adapter.parse({ official })[0].status).toBe('unknown');
  });

  it("reads the front page's hours for the day they were confirmed, and does without that page", () => {
    expect(adapter.hours(raw)).toEqual([{ from: '2026-12-28', to: '2026-12-28', opens: '10:00', closes: '18:00' }]);
    expect(adapter.hours({ official: raw.official })).toEqual([]);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/hlidarfjall/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
