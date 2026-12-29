import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('laajavuori');
const items = adapter.parse(raw);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

// The page of the evening of 2026-12-28.
describe('laajavuori adapter', () => {
  it('reads the slopes and lifts once each, with the two runs listed among the rest', () => {
    expect(names('run', 'open')).toEqual(['Eturi', 'Banaani', 'Pikkuri']);
    expect(names('run', 'closed')).toHaveLength(11);
    expect(names('run', 'closed').slice(-2)).toEqual(['Auriksen Ränni', 'FIS-kumpareet']);
    expect(names('lift', 'open')).toEqual(['Eturin ankkuri 1', 'Eturin ankkuri 2', 'Lumimaan sompa', 'Lumimaan Mattohissi']);
    expect(names('lift', 'closed')).toEqual(['Takarinteen ankkuri', 'Kilparinteen ankkuri']);
  });

  it('counts a state it does not know as unknown', () => {
    const official = raw.official.replace('data-open="1"', 'data-open="2"');
    expect(adapter.parse({ official })[0].status).toBe('unknown');
  });

  it('reads the update time and the hours', () => {
    expect(adapter.sourceChangedAt(raw)).toMatch(/-12-27T10:45/);
    expect(adapter.hours(raw)).toEqual([{ from: '2026-12-29', to: '2026-12-29', opens: '10:00', closes: '18:00' }]);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/laajavuori/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
