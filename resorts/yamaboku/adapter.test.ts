import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('yamaboku');
const raw = loadFixtures('yamaboku');
const parse = (official: string, today = '2026-12-28') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (id: string, from = items) => from.find((i) => i.source_id === id);

describe('yamaboku adapter', () => {
  it('reads the lifts and courses', () => {
    expect(items.filter((i) => i.kind === 'lift').map((i) => i.status)).toEqual(['closed', 'open', 'closed']);
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([2, 17]);
    expect(find('e')).toMatchObject({ kind: 'run', source_name: 'E ボーゲン', status: 'open' });
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T08:08:43+09:00');
  });

  it("doesn't guess at a new state or a course without one", () => {
    const feed = JSON.parse(raw.official);
    feed.lifts[1].status = 'new';
    delete feed.courses[4].open;
    const next = parse(JSON.stringify(feed));
    expect([find('lift2', next)!.status, find('e', next)!.status]).toEqual(['unknown', 'unknown']);
  });

  it("doesn't take yesterday's running lift for today's, as the site does", () => {
    const next = parse(raw.official, '2026-12-29');
    expect(find('lift2', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('e', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
    expect(find('lift1', next)).toMatchObject({ status: 'closed' });
  });

  it('refuses a feed without lifts', () => {
    expect(() => parse('{"lifts":[],"courses":[]}')).toThrow('yamaboku: lifts');
  });
});
