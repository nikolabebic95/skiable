import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('teine');
const parse = (html: string) => adapter.parse({ official: html }, loadResortConfig('teine'), undefined, '2026-12-29');

it('reads both zones before opening', () => {
  const items = parse(raw.official!);
  const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([0, 10, 14, 1]);
  expect(items.find((i) => i.source_name === 'Shirakaba No. 1 Lift')).toMatchObject({ sector: 'Olympia', basis: 'being prepared to open', hours: { opens: '09:00', closes: '19:40' } });
  expect(items.find((i) => i.source_name === "Women's Giant Slalom")).toMatchObject({ sector: 'Highland', status: 'open', basis: 'partly open' });
  expect(items.find((i) => i.source_name === '男女回転')?.status).toBe('closed');
  expect(adapter.sourceChangedAt!(raw, loadResortConfig('teine'))).toBe('2026-12-29T07:12:00');
});

it('only takes a running lift as open', () => {
  const states = ['運行中', '天候調査中', '一時運休中', '運休中'];
  let n = 0;
  const lifts = parse(raw.official!.replace(/運行予定/g, (s) => states[n++] ?? s)).filter((i) => i.kind === 'lift');
  expect(lifts.slice(0, 4).map((i) => i.status)).toEqual(['open', 'closed', 'closed', 'closed']);
});
