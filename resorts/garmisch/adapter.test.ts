import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('garmisch');
const raw = loadFixtures('garmisch');
const items = adapter.parse(raw, config);
const status = (name: string, from = items) => from.find((i) => i.source_name === name)?.status;
const count = (kind: string, state: string) => items.filter((i) => i.kind === kind && i.status === state).length;

describe('garmisch adapter', () => {
  it('counts the lifts the official list counts', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([11, 6]);
    expect(status('Hexenkesselbahn')).toBe('open');
    expect(status('Alpspitzbahn')).toBe('closed');
    expect(status('Bayerische Zugspitzbahn')).toBeUndefined();
    expect(status('Wankbahn')).toBeUndefined();
  });

  it('calls the upper half of 5b unknown only while just the lower one is open', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([16, 8, 0]);
    expect(status('5b Kandahar-Abfahrt oben')).toBe('open');
    expect(status('5b Kandahar-Abfahrt unten')).toBe('closed');
    const feed = JSON.parse(raw.intermaps);
    for (const s of feed.slopes) if (/^5b /.test(s.popup.title)) s.status = / unten$/.test(s.popup.title) ? 'open' : 'closed';
    const changed = adapter.parse({ ...raw, intermaps: JSON.stringify(feed) }, config);
    expect([status('5b Kandahar-Abfahrt oben', changed), status('5b Kandahar-Abfahrt unten', changed)]).toEqual(['unknown', 'open']);
  });

  it('keeps the state of each half of a run on one line while one is open', () => {
    const feed = JSON.parse(raw.intermaps);
    for (const s of feed.slopes) if (/^(1|4) .* unten$/.test(s.popup.title)) s.status = 'closed';
    const changed = adapter.parse({ ...raw, intermaps: JSON.stringify(feed) }, config);
    expect(status('4 Olympia Abfahrt oben', changed)).toBe('open');
    expect(status('4 Olympia Abfahrt unten', changed)).toBe('closed');
    expect(status('1 Kochelberg-Abfahrt oben', changed)).toBe('open');
    expect(status('1 Kochelberg-Abfahrt unten', changed)).toBe('closed');
  });

  it("reads each open lift's hours, and works without them", () => {
    const hours = (name: string) => items.find((i) => i.kind === 'lift' && i.source_name === name)?.hours;
    expect(hours('Kreuzeckbahn')).toEqual({ opens: '08:30', closes: '16:30' });
    expect(hours('Kandahar-Express')).toEqual({ opens: '09:00', closes: '16:00' });
    expect(hours('Rimmlermoos-Lift II')).toEqual({ opens: '08:45', closes: '16:00' });
    expect(items.filter((i) => i.hours)).toHaveLength(11);
    expect(adapter.parse({ intermaps: raw.intermaps }, config)).toHaveLength(items.length);
  });

  it("returns the feed's own update time", () => {
    expect(adapter.sourceChangedAt?.(raw, config, {})).toBe('2026-12-28T10:06:51');
  });
});
