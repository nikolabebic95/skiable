import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('aomorispring');
const raw = loadFixtures('aomorispring');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official: string, today = '2026-12-28') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const find = (kind: string, name: string, from = items) => from.find((i) => i.kind === kind && i.source_name === name);

describe('aomorispring adapter', () => {
  it('reads the lifts and both tables of courses', () => {
    expect([count(items, 'lift', 'open'), count(items, 'lift')]).toEqual([2, 4]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([2, 22]);
    expect(find('lift', 'Gondola')).toMatchObject({ status: 'open' });
    expect(find('lift', 'Diamond')).toMatchObject({ status: 'closed' });
    expect(find('run', 'Mainline')).toMatchObject({ status: 'open' });
    expect(find('run', 'Skyline')).toMatchObject({ status: 'open' });
    expect(find('run', 'Diamond')).toMatchObject({ status: 'closed' });
  });

  it("doesn't guess at a new state", () => {
    const other = parse(raw.official.replace('<td>Panorama</td><td>Closed', '<td>Panorama</td><td>On hold'));
    expect(find('run', 'Panorama', other)).toMatchObject({ status: 'unknown', raw_status: 'On hold' });
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(raw.official, '2026-12-29');
    expect(find('lift', 'Gondola', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('run', 'Mainline', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
  });

  it('gives the time of the last change, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T17:11:00');
    expect(() => parse('<html></html>')).toThrow('aomorispring: lifts');
  });
});
