import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('ozeiwakura');

beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-28T23:00:00Z') }));
afterEach(() => void vi.useRealTimers());

it("reads today's lifts and courses, not tomorrow's", () => {
  const items = adapter.parse(raw, loadResortConfig('ozeiwakura'), undefined, '2026-12-29');
  const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([0, 12, 3, 14]);
  expect(items.find((i) => i.source_name === 'ロックン広場 スノーエスカレーター')).toMatchObject({ status: 'closed', raw_status: '✕' });
  expect(adapter.sourceChangedAt!(raw, loadResortConfig('ozeiwakura'))).toBe('2026-12-29T07:02:00');
});

it('takes a triangle as partly open for a course and as being prepared for a lift', () => {
  const items = adapter.parse(raw, loadResortConfig('ozeiwakura'), undefined, '2026-12-29');
  expect(items.find((i) => i.source_name === 'ミルキーウェイ')).toMatchObject({ status: 'open', basis: 'partly open' });
  expect(items.find((i) => i.source_name === '岩鞍ゴンドラスーパーウェイ')).toMatchObject({ status: 'closed', basis: 'being prepared to open', hours: { opens: '08:30', closes: '15:15' } });
});
