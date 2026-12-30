import * as cheerio from 'cheerio';
import { afterEach, describe, expect, it, vi } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('stoten');
const raw = loadFixtures('stoten');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

afterEach(() => vi.useRealTimers());

// The page of the evening of 2026-12-28.
describe('stoten adapter', () => {
  it('reads the slopes and lifts; the lifts are closed for the night', () => {
    expect([lifts.length, open(lifts), runs.length, open(runs)]).toEqual([26, 0, 62, 26]);
    expect(run('Granis')).toMatchObject({ source_id: '1', status: 'closed' });
    expect(run('Vargen')).toMatchObject({ source_id: '2', status: 'open' });
  });

  it('takes the parts of a slope instead of the slope, without its number', () => {
    expect(run('Losvängen')).toBeUndefined();
    expect(run('Losvängen, övre')?.status).toBe('closed');
    expect(run('Losvängen, nedre')?.status).toBe('open');
    expect(run('Losvängen, nedre')?.source_id).toBeUndefined();
  });

  it('has no state for the twin lifts that disagree', () => {
    const $ = cheerio.load(raw.official);
    const cell = (name: string) => $('#tab-3 section').filter((_, el) => $(el).children('.name_cell').text().trim() === name).children('.open_cell');
    for (const name of ['Trippelliften 1', 'Dubbelliften 1', 'Dubbelliften 2']) cell(name).html('<i class="icon-check-square"></i>');
    const states = adapter.parse({ official: $.html() }, config).filter((i) => /^(Tripp|Dubb)elliften/.test(i.source_name)).map((i) => `${i.source_name} ${i.status}`);
    expect(states).toEqual(['Trippelliften 1 unknown', 'Trippelliften 2 unknown', 'Dubbelliften 1 open', 'Dubbelliften 2 open']);
  });

  it('reads the day of the snow report', () => {
    vi.useFakeTimers({ now: new Date('2027-01-02T09:00:00Z') });
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T00:00:00');
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/stoten/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
