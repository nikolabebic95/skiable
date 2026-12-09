import { describe, expect, it } from 'vitest';
import { loadSchedule, scheduledItems, validateSchedule, withSchedule, type Schedule } from './schedule.ts';

const schedule: Schedule = {
  source: { name: 'By hand', url: 'https://example.test' },
  timezone: 'Europe/Rome',
  items: [
    { no: 1, name: 'Salere', season: '2026-12-04..2027-04-18' },
    { no: 8, name: 'Mesola', season: '2026-12-12..2027-04-04' },
    { no: 21, name: 'Burz' },
  ],
  captures: [{ date: '2026-12-09', open: [21], closed: [1] }],
};
const at = (iso: string) => scheduledItems(schedule, new Date(iso)).map((i) => [i.source_name, i.status, i.basis]);

describe('scheduled status', () => {
  it("uses the day's capture for that day only, then falls back to the season", () => {
    expect(at('2026-12-09T10:00:00Z')).toEqual([
      ['Salere', 'closed', 'as captured by hand on 2026-12-09'],
      ['Mesola', 'closed', 'by season dates, 2026-12-12 to 2027-04-04'],
      ['Burz', 'open', 'as captured by hand on 2026-12-09'],
    ]);
    expect(at('2026-12-10T10:00:00Z')).toEqual([
      ['Salere', 'open', 'by season dates, 2026-12-04 to 2027-04-18'],
      ['Mesola', 'closed', 'by season dates, 2026-12-12 to 2027-04-04'],
      ['Burz', 'closed', 'no season announced'],
    ]);
    expect(at('2027-04-04T12:00:00Z')[1][1]).toBe('open');
    expect(at('2027-04-05T12:00:00Z')[1][1]).toBe('closed');
  });

  it("switches days at the resort's midnight, not UTC's", () => {
    expect(at('2026-12-09T23:30:00Z')[0][1]).toBe('open'); // 00:30 on the 10th in Italy
    expect(at('2026-12-08T23:30:00Z')[0][1]).toBe('closed');
  });

  it('never overrides an item a live source reports', () => {
    const live = [{ kind: 'run' as const, source_name: 'salere', status: 'closed' as const }];
    const merged = withSchedule(live, scheduledItems(schedule, new Date('2026-12-10T10:00:00Z')));
    expect(merged.map((i) => [i.source_name, i.status])).toEqual([['salere', 'closed'], ['Mesola', 'closed'], ['Burz', 'closed']]);
  });

  it('rejects typos instead of silently showing them as closed', () => {
    expect(() => validateSchedule({ ...schedule, items: [{ no: 1, name: 'A', season: '04/12/26 - 18/04/27' }] }, 'x')).toThrow(/YYYY-MM-DD/);
    expect(() => validateSchedule({ ...schedule, captures: [{ date: '2026-12-09', open: [99] }] }, 'x')).toThrow(/unknown 99/);
    expect(() => validateSchedule({ ...schedule, items: [{ no: 1, name: 'A' }, { no: 1, name: 'B' }] }, 'x')).toThrow(/1 is listed twice/);
  });

  it('lists lifts as "L<no>" and repeated or unnumbered rows by their ref, and matches by number only when asked', () => {
    const s: Schedule = {
      ...schedule,
      items: [
        { no: 1, name: 'Falzarego - Lagazuoi', kind: 'lift' },
        { no: 1, name: 'Armentarola' },
        { no: 48, ref: '48 Canalini 1', name: 'Canalini 1' },
        { no: 48, ref: '48 Canalini 2', name: 'Canalini 2' },
        { ref: 'Campo Scuola Socrepes', name: 'Campo Scuola Socrepes' },
      ],
      captures: [{ date: '2026-12-09', open: ['L1', '48 Canalini 2', 'Campo Scuola Socrepes'], closed: [1, '48 Canalini 1'] }],
    };
    const items = (sched: Schedule) => scheduledItems(validateSchedule(sched, 'x'), new Date('2026-12-09T10:00:00Z')).map((i) => [i.source_name, i.status, i.source_id]);
    expect(items(s)).toEqual([
      ['Falzarego - Lagazuoi', 'open', undefined],
      ['Armentarola', 'closed', undefined],
      ['Canalini 1', 'closed', '48 Canalini 1'],
      ['Canalini 2', 'open', '48 Canalini 2'],
      ['Campo Scuola Socrepes', 'open', 'Campo Scuola Socrepes'],
    ]);
    expect(items({ ...s, match_by_number: true }).map((i) => i[2])).toEqual(['1', '1', '48 Canalini 1', '48 Canalini 2', 'Campo Scuola Socrepes']);
  });

  it("loads Arabba's transcription", () => {
    const arabba = loadSchedule('arabba')!;
    expect(arabba.items).toHaveLength(38);
    expect(scheduledItems(arabba, new Date('2026-12-09T10:00:00Z')).filter((i) => i.status === 'open')).toHaveLength(17);
  });

  it("loads Cortina's transcription, lifts included", () => {
    const cortina = loadSchedule('cortina')!;
    const items = scheduledItems(cortina, new Date('2026-12-10T10:00:00Z'));
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(85);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(34);
    expect(items.filter((i) => i.status === 'open')).toHaveLength(32);
  });
});
