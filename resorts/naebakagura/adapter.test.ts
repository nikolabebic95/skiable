import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('naebakagura'), loadResortConfig('naebakagura'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

it("reads naebakagura's courses and lifts", () => {
  expect([count('run'), count('lift')]).toEqual([[23, 53], [15, 28]]);
  expect(find('run', 'naeba J1')).toMatchObject({ source_name: '筍平ゲレンデ', status: 'open' });
  expect(find('run', 'kagura F3')).toMatchObject({ source_name: 'かぐら連絡コース', status: 'closed' });
  expect(find('lift', 'kagura MR')).toMatchObject({ status: 'open', hours: { closes: '16:00', last_ascent: '14:00' } });
});
