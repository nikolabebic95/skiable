import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('togari');
const config = loadResortConfig('togari');
const parse = (html = raw.official!, today = '2026-12-29') => adapter.parse({ official: html }, config, undefined, today);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const count = (kind: string, status: string) => parse().filter((i) => i.kind === kind && i.status === status).length;

it('reads the lifts and the courses of both fields', () => {
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([4, 0, 13, 4]);
  expect(find('アーストップリフト')).toMatchObject({ kind: 'lift', status: 'open', sector: 'Earth Dragon Field' });
  expect(find('ファングライン')).toMatchObject({ kind: 'run', status: 'open', sector: 'Sky Dragon Field' });
  expect(find('スパイクライン')?.status).toBe('open'); // with a note after the name on the page
  expect(find('クローライン')).toMatchObject({ status: 'closed', raw_status: 'クローズ' });
  expect(find('スパイクテール')).toMatchObject({ status: 'closed', basis: 'on hold' });
});

it('refuses a page without states', () => {
  expect(() => parse('<html></html>')).toThrow('togari: lifts');
  expect(() => parse(raw.official!.replace(/is-(on|off|hold)/g, 'x'))).toThrow('togari: lifts');
});