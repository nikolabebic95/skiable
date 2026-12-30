import { describe, expect, it } from 'vitest';
import { boyneAdapter } from './boyne.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'America/New_York' } as ResortConfig;
const adapter = boyneAdapter();

const area = (name: string, lifts: object[], trails: object[] = [{ name: 'Run', status: 'Open' }]) => ({ name, lifts: { lift: lifts }, trails: { trail: trails } });
const report = (areas: object[], rest: object = {}) => ({ boyne: JSON.stringify({ ...rest, facilities: { areas: { area: areas } } }) });
const chair = (openTime: string | null, closeTime: string | null, rest: object = {}) => ({ name: 'Chair', type: 'Chairlift', status: 'Open', openTime, closeTime, ...rest });
const run = (status: string | null, comment?: string) =>
  adapter.parse(report([area('Front', [chair(null, null)], [{ name: 'Run', status, comment }])]), config).find((i) => i.kind === 'run')!;

describe('Boyne adapter', () => {
  it.each([
    ['Open', 'open', undefined],
    ['Closed', 'closed', undefined],
    ['On Hold', 'closed', 'on hold'],
    ['Delayed', 'closed', 'opening delayed'],
    ['Scheduled', 'unknown', 'scheduled, but not reported open yet'],
    ['Scenic Only', 'unknown', undefined],
    ['', 'unknown', undefined],
    [null, 'unknown', undefined],
  ])('reads %s as %s', (state, status, basis) => {
    const it = run(state);
    expect([it.status, it.basis]).toEqual([status, basis]);
  });

  it.each([
    ['Open', 'Lower only', 'unknown'],
    ['Closed', 'Open from Tote Road', 'unknown'],
    ['Open', 'Lessons only', 'closed'],
    ['Open', 'Groomed overnight', 'open'],
    ['Closed', 'Lower only', 'closed'],
  ])('reads %s with the comment "%s" as %s', (state, comment, status) => {
    expect(run(state, comment).status).toBe(status);
  });

  it('gives only the terrain parks it is asked for', () => {
    const park = (name: string, status: string) => ({ name, status });
    const parks = { parks: { park: [park('Stash', 'Closed'), park('Run', 'Open')] } };
    const raw = report([{ ...area('Front', [chair(null, null)]), freestyleTerrain: parks }]);
    const runs = (a: typeof adapter) => a.parse(raw, config).filter((i) => i.kind === 'run').map((i) => [i.source_name, i.status]);
    expect(runs(adapter)).toEqual([['Run', 'open']]);
    expect(runs(boyneAdapter({ parks: /^Stash$/ }))).toEqual([['Run', 'open'], ['Stash', 'closed']]);
  });

  it('leaves out uphill and Nordic trails', () => {
    const lift = [chair(null, null)];
    const raw = report([area('Front', lift), area('Uphill Routes', []), area('Nordic', [], [{ name: 'Loop', status: 'Open' }]), area('Back', [], [{ name: 'XC', type: 'Cross Country', status: 'Open' }])]);
    expect(adapter.parse(raw, config).filter((i) => i.kind === 'run').map((i) => i.sector)).toEqual(['Front']);
  });

  it("takes the day's hours from a lift's comment before its time fields", () => {
    const hours = (lift: object) => adapter.parse(report([area('Front', [lift])]), config).find((i) => i.kind === 'lift')!.hours;
    expect(hours(chair('09:00', '16:00', { comment: '8AM- 3:15PM' }))).toEqual({ opens: '08:00', closes: '15:15' });
    expect(hours(chair('09:00', '16:00', { comment: 'Singles line' }))).toEqual({ opens: '09:00', closes: '16:00' });
    expect(hours(chair(null, '16:00'))).toBeUndefined();
  });

  it('takes the hours from lifts that run, without carpets, for the resort or per area', () => {
    const raw = report([
      area('Front', [chair('09:00', '16:00'), chair('07:00', '18:00', { status: 'Closed' }), chair('08:00', '17:00', { type: 'Magic Carpet' })]),
      area('Back', [chair('10:00', '21:00')]),
    ]);
    expect(adapter.hours(raw, config)).toMatchObject([{ opens: '09:00', closes: '21:00' }]);
    expect(boyneAdapter({ hoursPerArea: true }).hours(raw, config)).toEqual([
      { opens: '09:00', closes: '16:00', sector: 'Front' },
      { opens: '10:00', closes: '21:00', sector: 'Back' },
    ]);
  });

  it('keeps the hours with their area while all its lifts are closed', () => {
    const raw = report([area('Front', [chair('09:00', '21:00', { status: 'Closed' })]), area('Back', [chair(null, null)])]);
    expect(boyneAdapter({ hoursPerArea: true }).hours(raw, config)).toEqual([{ opens: '09:00', closes: '21:00', sector: 'Front' }]);
  });

  it("dates the report by the later of the lifts' and the trails' last edit", () => {
    expect(adapter.sourceChangedAt(report([], { liftsUpdated: '2026-12-28T08:10:00-05:00', trailsUpdated: '2026-12-28T10:42:00-05:00' }))).toBe('2026-12-28T10:42:00-05:00');
    expect(adapter.sourceChangedAt(report([]))).toBeUndefined();
  });

  it.each([
    ['no response', {}, 'missing'],
    ['a page instead of JSON', { boyne: '<html>' }, 'not JSON'],
    ['no lifts', report([area('Front', [])]), 'no lifts'],
    ['no trails', report([area('Front', [chair(null, null)], [])]), 'no trails'],
  ])('fails on %s', (_, raw, message) => {
    expect(() => adapter.parse(raw as Record<string, string>, config)).toThrow(message);
  });
});
