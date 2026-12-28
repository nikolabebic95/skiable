import { describe, expect, it, vi } from 'vitest';
import { changedAt, takasuAdapter } from './takasu.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'Asia/Tokyo' } as ResortConfig;

type Lift = [name: string, hours: string, state: string, notice?: string];
const table = (head: string[], rows: string[][]) =>
  `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>\r\n${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('\r\n')}</table>`;
const page = (date: string, lifts: Lift[], runs: string[][] = [['中央', '◯']]) =>
  `<section class="date"><time>${date}</time></section>\r\n` +
  table(['リフト名', '運行時間', '運行可否', 'お知らせ'], lifts.map(([n, h, s, i = '']) => [n, h, s, i])) +
  table(['コース名', '滑走状況', 'お知らせ'], runs.map((r) => [...r, '']));

const day = takasuAdapter({ a: { name: 'A', plansNextDay: true } });
const night = takasuAdapter({ a: { name: 'A' } });
const LIFT: Lift = ['第1ペア', '8:00～16:30', '◯'];
const TODAY = '2026-12-29 AM5:00';
const lift = (l: Lift) => night.parse({ a: page(TODAY, [l, LIFT]) }, config, undefined, '2026-12-29')[0];

describe('Takasu condition pages', () => {
  it.each([
    ['◯', { status: 'open' }],
    ['○', { status: 'open' }],
    ['〇', { status: 'open' }],
    ['△', { status: 'open', basis: 'partly open' }],
    ['×', { status: 'closed' }],
    ['—', { status: 'closed' }],
    ['☆', { status: 'unknown', raw_status: '☆' }],
  ])('reads the state "%s"', (symbol, expected) => {
    const items = night.parse({ a: page(TODAY, [LIFT], [['X', symbol], ['Y', '×']]) }, config, undefined, '2026-12-29');
    expect(items.find((i) => i.source_name === 'X')).toMatchObject({ kind: 'run', sector: 'A', source_key: 'a', ...expected });
  });

  it("reads a lift's hours", () => {
    expect(lift(['L', '8：00～15：30（上り乗車最終）', '◯']).hours).toEqual({ opens: '08:00', closes: '15:30', last_ascent: '15:30' });
    expect(lift(['L', '6:00 ～ 22:30', '◯', '16:30～18:00 の間は運行を休止']).hours).toEqual({ opens: '06:00', closes: '22:30', note: 'closed 16:30–18:00' });
    expect(lift(['L', '準備次第 ～ 16:30', '◯'])).toMatchObject({ status: 'open', basis: 'starts once it is prepared' });
    expect(lift(['L', '準備中', '×'])).not.toHaveProperty('basis');
  });

  it('leaves out tables with other headings, such as parks', () => {
    const park = table(['パーク名', '滑走状況'], [['Park', '◯']]);
    expect(night.parse({ a: page(TODAY, [LIFT]) + park }, config, undefined, '2026-12-29').map((i) => i.source_name)).toEqual(['第1ペア', '中央']);
  });

  it.each([
    ['2026-12-28 PM6:00', '2026-12-28T18:00:00'],
    ['2026-12-28 PM12:05', '2026-12-28T12:05:00'],
    ['2026-12-28 AM12:05', '2026-12-28T00:05:00'],
    ['2026-12-29 05:51 更新', '2026-12-29T05:51:00'],
    ['準備中', undefined],
  ])('reads the update time "%s"', (text, expected) => {
    expect(changedAt(page(text, []))).toBe(expected);
  });

  it("takes an evening update for the next day's only where the resort plans ahead", () => {
    const state = (adapter: typeof day, date: string, today: string) => adapter.parse({ a: page(date, [LIFT]) }, config, undefined, today)[0].status;
    expect(state(day, '2026-12-31 PM6:00', '2027-01-01')).toBe('open');
    expect(state(day, '2026-12-31 PM6:00', '2027-01-02')).toBe('unknown');
    expect(state(day, '2026-12-31 AM8:00', '2027-01-01')).toBe('unknown');
    expect(state(night, '2026-12-31 PM6:00', '2027-01-01')).toBe('unknown');
    expect(state(night, '2026-12-31 PM6:00', '2026-12-31')).toBe('open');
  });

  it('keeps one area when the other fails, and fails without either', () => {
    const both = takasuAdapter({ a: { name: 'A' }, b: { name: 'B' } });
    const failed = vi.fn();
    expect(both.parse({ a: page(TODAY, [LIFT]), b: '<html></html>' }, config, failed, '2026-12-29').map((i) => i.sector)).toEqual(['A', 'A']);
    expect(failed).toHaveBeenCalledExactlyOnceWith('b', expect.stringContaining('B: lifts'));
    expect(both.parse({ b: page(TODAY, [LIFT]) }, config, undefined, '2026-12-29')).toHaveLength(2);
    expect(() => both.parse({ a: '<html></html>' }, config, undefined, '2026-12-29')).toThrow('test: A: lifts');
  });

  it('gives the older of two update times, and leaves out a page that has none', () => {
    const [older, newer] = [page('2026-12-27 AM5:00', [LIFT]), page(TODAY, [LIFT])];
    expect(takasuAdapter({ a: { name: 'A' }, b: { name: 'B' } }).sourceChangedAt({ a: newer, b: older })).toBe('2026-12-27T05:00:00');
    const part = takasuAdapter({ a: { name: 'A' }, b: { name: 'B', undated: true } });
    expect(part.sourceChangedAt({ a: newer, b: older })).toBe('2026-12-29T05:00:00');
    expect(part.undatedPart).toBe('B');
  });
});
