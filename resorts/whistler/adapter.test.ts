import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('whistler');
const raw = loadFixtures('whistler');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (name: string) => runs.find((r) => r.source_name === name);
const lift = (name: string) => lifts.find((l) => l.source_name === name);

const page = (feed: object) => `<script>FR.TerrainStatusFeed = ${JSON.stringify(feed)};\nFR.LiftStatusFilters = [];</script>`;
const feed = (date: string, status: string, trail: object = { Name: 'A } "quoted" {', IsOpen: true }) => ({
  Date: date,
  Lifts: [{ Name: 'L', Status: status, Type: 'quad', Mountain: 'Blackcomb Lifts', OpenTime: '09:00', CloseTime: '15:00' }],
  GroomingAreas: [{ Name: 'Area', Trails: [trail] }],
});
// 06:19 and 10:00 in Whistler; the site stamps its feed in Mountain Time.
const BEFORE = '2026-12-24T07:19:43-07:00';
const AFTER = '2026-12-24T11:00:00-07:00';
const liftAt = (date: string, status: string) => adapter.parse({ official: page(feed(date, status)) }, config).find((i) => i.kind === 'lift');

describe('whistler adapter', () => {
  it('parses every trail and lift', () => {
    expect(runs).toHaveLength(299);
    expect(lifts).toHaveLength(31);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(208);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items', () => {
    expect(run('Mainline Lower')).toMatchObject({ status: 'closed', sector: 'Excalibur / Blackcomb Gondola - Lower' });
    expect(run('Ridge Runner Upper')?.status).toBe('open');
    expect(lift('Admin Carpet - Blackcomb')?.status).toBe('closed');
    expect(lift('Blackcomb Gondola - Lower')).toMatchObject({ status: 'open', raw_status: 'Scheduled', sector: 'Blackcomb', hours: { opens: '09:00', closes: '15:00' } });
  });

  it('tells the two runs called Expressway apart', () => {
    expect(runs.filter((r) => /^Expressway/.test(r.source_name)).map((r) => r.source_name)).toEqual(['Expressway (7th Heaven)', 'Expressway (Big Red)']);
  });

  it('counts a scheduled lift as open only until its opening time in Whistler', () => {
    expect(liftAt(BEFORE, 'Scheduled')?.status).toBe('open');
    expect(liftAt(AFTER, 'Scheduled')?.status).toBe('unknown');
  });

  it('maps the other lift statuses, never guessing open', () => {
    expect(['Open', 'Closed', 'On-Hold', 'Unknown', 'Something new'].map((s) => liftAt(AFTER, s)?.status)).toEqual(['open', 'closed', 'closed', 'unknown', 'unknown']);
  });

  it('reads the feed past braces and quotes in names, and a trail without a flag as unknown', () => {
    const parsed = (trail: object) => adapter.parse({ official: page(feed(AFTER, 'Open', trail)) }, config).find((i) => i.kind === 'run');
    expect(parsed({ Name: 'A } "quoted" {', IsOpen: true })).toMatchObject({ source_name: 'A } "quoted" {', status: 'open' });
    expect(parsed({ Name: 'B' })?.status).toBe('unknown');
  });

  it('gives runs the hours of the lifts up the mountain, not of the gondola down to the village', () => {
    expect(lift('Excalibur Gondola - Lower')?.hours?.closes).toBe('17:30');
    expect(adapter.hours(raw, config)).toEqual([{ opens: '09:00', closes: '15:45' }]);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ official: '<html>nope</html>' }, config)).toThrow(/no TerrainStatusFeed/);
    expect(() => adapter.parse({ official: page({ ...feed(AFTER, 'Open'), GroomingAreas: [] }) }, config)).toThrow(/no trails/);
    expect(() => adapter.parse({ official: page({ ...feed(AFTER, 'Open'), Lifts: [{ Name: 'L', Status: 1 }] }) }, config)).toThrow(/in words/);
  });
});
