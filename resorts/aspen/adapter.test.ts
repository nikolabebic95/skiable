import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('aspen');
const items = adapter.parse(raw);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (name: string) => runs.find((r) => r.source_name === name);
const lift = (name: string) => lifts.find((l) => l.source_name === name);
const perMountain = (list: typeof items) => ['Snowmass', 'Aspen Mountain', 'Aspen Highlands', 'Buttermilk'].map((m) => list.filter((i) => i.sector?.startsWith(`${m} · `)).length);

const trailFeed = (trail: object) => JSON.stringify({ areas: [{ name: 'Main', trails: [{ name: 'T', difficulty: 'expert', ...trail }] }] });
const liftFeed = (status: string) => JSON.stringify({ liftStatuses: [{ liftName: 'L', status, area: 'Main', type: '4', hoursOfOperation: '9:00 AM - 3:30 PM' }] });

describe('aspen adapter', () => {
  it('parses every run and lift of all four mountains, without the uphill routes', () => {
    expect(perMountain(runs)).toEqual([131, 139, 124, 49]);
    expect(perMountain(lifts)).toEqual([19, 6, 5, 5]);
    expect(runs.some((r) => /uphill/i.test(r.source_name + r.sector))).toBe(false);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('gives every item a name of its own', () => {
    for (const list of [runs, lifts]) expect(new Set(list.map((i) => i.source_name)).size).toBe(list.length);
    expect(run('Buckskin (Snowmass)')?.status).toBe('closed');
    expect(run('Buckskin (Buttermilk)')?.status).toBe('open');
    expect(runs.filter((r) => /^Jim's/.test(r.source_name)).map((r) => r.source_name)).toEqual(["Jim's (intermediate)", "Jim's (expert)"]);
  });

  it('takes a run as open from isDayOpen, not from isOpen', () => {
    const status = (trail: object) => adapter.parse({ ...raw, 'buttermilk-runs': trailFeed(trail) }).find((i) => i.source_name === 'T')?.status;
    expect(status({ isOpen: true, isDayOpen: false })).toBe('closed');
    expect(status({ isOpen: false, isDayOpen: true })).toBe('open');
    expect(status({ isOpen: true })).toBe('unknown');
  });

  it('maps lift statuses, never guessing open', () => {
    const parsed = (status: string) => adapter.parse({ ...raw, 'buttermilk-lifts': liftFeed(status) }).find((i) => i.source_name === 'L');
    expect(['Open', 'Closed', 'On Hold', 'Something new'].map((s) => parsed(s)?.status)).toEqual(['open', 'closed', 'closed', 'unknown']);
    expect(parsed('On Hold')?.basis).toBe('on hold');
  });

  it("keeps the village gondola's evening hours out of the resort's", () => {
    expect(lift('Sky Cab Gondola')?.hours).toEqual({ opens: '08:00', closes: '21:00' });
    expect(adapter.hours(raw)).toEqual([{ opens: '09:00', closes: '15:30' }]);
    expect(lift('Magic Carpet')?.hours).toBeUndefined();
  });

  it('fails when any mountain is missing or empty', () => {
    expect(() => adapter.parse({ ...raw, 'aspen-highlands-runs': '' })).toThrow(/missing "aspen-highlands-runs"/);
    expect(() => adapter.parse({ ...raw, 'buttermilk-runs': '{"areas":[]}' })).toThrow(/no runs in "buttermilk-runs"/);
    expect(() => adapter.parse({ ...raw, 'snowmass-lifts': '{"liftStatuses":[]}' })).toThrow(/no lifts in "snowmass-lifts"/);
    expect(() => adapter.parse({ ...raw, 'snowmass-runs': '<html>' })).toThrow(/not JSON/);
  });
});
