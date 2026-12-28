import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('togakushi');
const raw = loadFixtures('togakushi');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official = raw.official) => adapter.parse({ official }, config);
const find = (name: string, from = parse()) => from.find((i) => i.source_name === name);

describe('togakushi adapter', () => {
  it('reads the lifts and the courses, without the level after the name', () => {
    const items = parse();
    expect([count(items, 'lift', 'open'), count(items, 'lift')]).toEqual([3, 7]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([10, 22]);
    expect([find('第3クワッドリフト')?.status, find('第6クワッドリフト')?.status]).toEqual(['open', 'closed']);
    expect([find('ドリームコース')?.status, find('お仙水コース')?.status]).toEqual(['open', 'closed']);
  });

  it('reads the states that are a text', () => {
    expect(find('高妻コース')).toMatchObject({ status: 'open', raw_status: '◯非圧雪' });
    const withText = (text: string) => find('高妻コース', parse(raw.official.replaceAll('◯非圧雪', text)));
    expect(withText('一部オープン')).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(withText('調整中')?.status).toBe('unknown');
  });

  it('refuses a page without states', () => {
    expect(() => parse('<html></html>')).toThrow('togakushi: lifts');
  });
});
