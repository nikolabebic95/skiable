import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('marunuma');
const config = loadResortConfig('marunuma');
const parse = (html = raw.official!) => adapter.parse({ official: html }, config);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const open = (kind: string) => parse().filter((i) => i.kind === kind && i.status === 'open').map((i) => i.source_name);

it('reads the lifts with their hours and the courses, without the snow park', () => {
  expect(parse()).toHaveLength(8 + 18);
  expect(open('lift')).toEqual(['中央ペアリフト', '第1ペアリフト', '第2ペアリフト', '第3ペアリフト', '第5スーパーツインリフト']);
  expect(open('run')).toEqual(['ローズ', 'グリーン', 'バイオレットA', 'イエローA', 'イエローB', 'イエローC', 'オレンジ上部', 'キッズパーク']);
  expect(find('第1ペアリフト')?.hours).toEqual({ opens: '08:30', closes: '16:00' }); // "8:30-16:00", the others "8:30~16:00"
  expect(find('Nikkoshiranesan Ropeway')).toMatchObject({ kind: 'lift', status: 'closed', raw_status: '× 営業前' });
});

it("reads today's column, not tomorrow's, and a lift on hold as closed", () => {
  const html = raw.official!.replace(/(<th>第3ペアリフト<\/th><td>)◯/, '$1△').replace(/(<th>ローズ<\/th><td>中級<\/td><td>)◯/, '$1×');
  expect(find('第3ペアリフト', parse(html))).toMatchObject({ status: 'closed', basis: 'on hold' });
  expect(find('第3ペアリフト', parse(html))?.hours).toBeUndefined();
  expect(find('ローズ', parse(html))?.status).toBe('closed');
});

it('refuses a page without states', () => {
  expect(() => parse('<html></html>')).toThrow('marunuma: lifts');
  expect(() => parse(raw.official!.replace('コース名', 'x'))).toThrow('marunuma: courses');
});
