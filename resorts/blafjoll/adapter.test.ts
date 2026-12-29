import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('blafjoll');
const raw = loadFixtures('blafjoll');
const items = adapter.parse(raw);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

// The page of the evening of 2026-12-28.
describe('blafjoll adapter', () => {
  it('reads the lifts and runs, without the hidden lift and the cross-country trails', () => {
    expect(names('run', 'closed')).toEqual(['Kóngsgil', 'Norðurleið', 'Norðurleið frá Drottningu', 'Norðurleið frá Kóngi']);
    expect(names('lift', 'closed')).toHaveLength(16);
    expect(items).toHaveLength(20);
    expect(items.find((i) => i.source_name === 'Gosinn')?.sector).toBe('Suðursvæði');
  });

  it('reads open ones, and a state it does not know as unknown', () => {
    const official = raw.official.replace('leid="2" class="closed "', 'leid="2" class="open "').replace('leid="17" class="closed "', 'leid="17" class="new"');
    const changed = adapter.parse({ official });
    expect(changed.filter((i) => i.status !== 'closed').map((i) => [i.source_name, i.status])).toEqual([['Drottningin', 'open'], ['Kóngsgil', 'unknown']]);
  });

  it('reads the usual hours by weekday, after the special days around New Year', () => {
    expect(adapter.hours(raw, config, '2027-01-01')).toEqual([]);
    expect(adapter.hours(raw, config, '2027-01-02')).toEqual([{ opens: '10:00', closes: '17:00' }]);
    expect(adapter.hours(raw, config, '2027-01-04')).toEqual([{ opens: '14:00', closes: '21:00' }, { opens: '17:00', closes: '20:00', sector: 'Suðursvæði' }]);
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' })).toThrow(/blafjoll/);
    expect(() => adapter.parse({})).toThrow(/missing/);
  });
});
