import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('yongpyong');
const raw = loadFixtures('yongpyong');
const parse = (official: string, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);
const lift = (name: string) => items.find((i) => i.kind === 'lift' && i.source_name === name);

// The page of 2026-12-29, 08:51 in Korea.
describe('yongpyong adapter', () => {
  it('reads the day states of the slopes and lifts', () => {
    expect(names('run', 'open')).toEqual(['Yellow', 'New Yellow', 'Mega Green', 'Pink', 'Gold Paradise', 'Red Paradise', '레드골드브릿지', 'Gold Valley', 'New Red', 'Red']);
    expect(names('run', 'closed')).toHaveLength(11);
    expect(names('lift', 'open')).toEqual(['Gold', 'Bridge', 'Red', 'New Red', 'Pink', 'Yellow', 'New Yellow', 'Green', 'New Green', 'Blue', 'Rainbow Gondola']);
    expect(names('lift', 'closed')).toEqual(['New Gold', 'Silver', 'Rainbow']);
  });

  it('has the day hours, with night skiing as a note', () => {
    expect(lift('Gold')?.hours).toEqual({ opens: '08:30', closes: '16:30', note: 'night skiing 18:00–22:00' });
    expect(lift('New Red')?.hours).toEqual({ opens: '08:30', closes: '16:30' });
    expect(lift('Silver')?.hours).toBeUndefined();
  });

  it("doesn't take another day's page for today's", () => {
    const old = parse(raw.official, '2026-12-30');
    expect(new Set(old.map((i) => i.status))).toEqual(new Set(['unknown']));
    expect(old[0].basis).toBe('the page is about 2026-12-29');
  });

  it('throws on a page it does not recognise', () => {
    expect(() => parse('<html><body>nope</body></html>')).toThrow(/yongpyong/);
    expect(() => parse(raw.official.replace(/OPEN|CLOSE/g, '?'))).toThrow(/known state/);
  });
});
