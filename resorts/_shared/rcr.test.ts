import { describe, expect, it } from 'vitest';
import type { ResortConfig } from '../../scripts/lib/types.ts';
import { rcrAdapter } from './rcr.ts';

const config = { id: 'test', timezone: 'America/Edmonton' } as ResortConfig;
const adapter = rcrAdapter({ hoursNames: { TimberExpress: 'TimberBowl' } });

const set = (id: string, html: string) =>
  `if (parent.document.getElementById('${id}')) {parent.document.getElementById('${id}').innerHTML= "${html}";}\n`;
const lift = (id: string, name: string, state: string) => set(`snowReport${id}Status`, `${name}: <span style='color:#006bb6;'>${state}</span> `);
const area = (name: string, state: string) => `<table class='bowlTblStatus'><tr><td><div>${state}</div></td><td>${name}</td></tr></table>`;
const today = (stamp: string) => set('snowReportTH_SnowreportTodaySaveDate', stamp);
const LIFT = lift('Easter', 'EASTER', 'OPEN');
const AREA = set('snowReportCedarBowl', area('SNAKE RIDGE', 'Open'));

type Run = [number: string, name: string, state: string];
const list = (saveDate: string | undefined, ...runs: Run[]) =>
  JSON.stringify({ saveDate, runsOpen: '1', northstar: { runs: Object.fromEntries(runs.map(([runNumber, runName, runStatus], i) => [i, { runNumber, runName, runStatus }])) } });
const runsOf = (raw: Record<string, string>) => adapter.parse(raw, config).filter((i) => i.kind === 'run');

describe('RCR adapter', () => {
  it("reads the terrain status, and doesn't guess at other states", () => {
    const states = ['Open', 'Closed', 'Stand By', 'Snow Safety'];
    expect(runsOf({ official: LIFT + set('snowReportCedarBowl', states.map((s) => area(s, s)).join('')) })).toMatchObject([
      { status: 'open', sector: 'Cedar Bowl' },
      { status: 'closed' },
      { status: 'closed', basis: 'on standby', raw_status: 'Stand By' },
      { status: 'unknown', raw_status: 'Snow Safety' },
    ]);
  });

  it('takes the hours from the file, and does without it', () => {
    const official = lift('TimberExpress', 'TIMBER BOWL EXPRESS QUAD', 'OPEN') + AREA;
    const hours = JSON.stringify({ openTimeTimberBowl: 'Opens%20at%209%3A30am', closeTimeTimberBowl: 'Closes%20at%204%3A30pm' });
    const lifts = (raw: Record<string, string>) => adapter.parse(raw, config).filter((i) => i.kind === 'lift');
    expect(lifts({ official, hours })).toMatchObject([{ status: 'open', hours: { opens: '09:30', closes: '16:30' } }]);
    expect(lifts({ official })[0]).toMatchObject({ source_name: 'TIMBER BOWL EXPRESS QUAD', status: 'open' });
    expect(lifts({ official })[0].hours).toBeUndefined();
  });

  it('prefers the run list, and gives a number only to runs that have it to themselves', () => {
    const runs = list('2026-12-28 06:39:46', ['5', 'Rosa (Top)', 'Open'], ['5', 'Rosa (Bottom)', 'Closed'], ['1', " Moe's", 'Open']);
    const found = runsOf({ official: today('DECEMBER 28, 2026 | 9:44am ') + LIFT + AREA, runs });
    expect(found.map((r) => [r.source_id, r.source_name, r.status])).toEqual([
      [undefined, 'Rosa (Top)', 'open'],
      [undefined, 'Rosa (Bottom)', 'closed'],
      ['1', "Moe's", 'open'],
    ]);
  });

  it("doesn't trust a run list that is no longer updated", () => {
    const official = today('DECEMBER 28, 2026 | 9:44am ') + LIFT;
    const state = (saved: string | undefined) => runsOf({ official, runs: list(saved, ['1', 'Main', 'Open']) })[0];
    expect(state('2026-12-27 06:39:46').status).toBe('open');
    expect(state('2025-12-15 06:39:46')).toMatchObject({ status: 'unknown', basis: 'run list not updated since 2025-12-15' });
    expect(state(undefined).status).toBe('unknown');
  });

  it('dates the report by its oldest part, leaving out a date without a time', () => {
    const lifts = (stamp: string) => set('snowReportTH_SnowreportLiftsSaveDate', stamp);
    const areas = set('snowReportTH_SnowreportBowlsSaveDate', 'DECEMBER 28, 2026 | 10:43am ');
    expect(adapter.sourceChangedAt({ official: lifts('DECEMBER 27, 2026 | 1:05pm ') + areas }, config)).toBe('2026-12-27T13:05:00');
    expect(adapter.sourceChangedAt({ official: lifts('Dec 28, 2026  ') + areas }, config)).toBe('2026-12-28T10:43:00');
    expect(adapter.sourceChangedAt({ official: lifts('Dec 28, 2026  ') }, config)).toBeUndefined();
  });

  it('refuses a response without lifts or runs', () => {
    expect(() => adapter.parse({ official: AREA }, config)).toThrow('no lifts');
    expect(() => adapter.parse({ official: LIFT }, config)).toThrow('no runs');
    expect(() => adapter.parse({}, config)).toThrow('missing "official"');
  });
});
