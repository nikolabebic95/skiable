import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('takatsue');
const config = loadResortConfig('takatsue');
const parse = (html = raw.official!) => adapter.parse({ official: html }, config, undefined, '2026-12-29');
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);
const count = (kind: string, status: string) => parse().filter((i) => i.kind === kind && i.status === status).length;

it('reads the lifts and the courses, all closed before the season', () => {
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([0, 8, 0, 21]);
  expect(find('Sky Road 1')).toMatchObject({ kind: 'lift', status: 'closed' });
  expect(find('No. 6 Single Lift')?.kind).toBe('lift');
});

// Open was only seen in the page's legend so far.
it('reads the open class', () => {
  const open = parse(raw.official!.replace(/status--close/g, 'status--open'));
  expect(find('Sky Road 1', open)?.status).toBe('open');
});

it('refuses a page without states', () => {
  expect(() => parse('<html></html>')).toThrow('takatsue: lifts');
  expect(() => parse(raw.official!.replace(/status--(open|close)/g, 'x'))).toThrow('takatsue: lifts');
});
