import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('hachimantai');
const raw = loadFixtures('hachimantai');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (pages = raw, today = '2026-12-28') => adapter.parse(pages, config, undefined, today);
const items = parse();
const find = (id: string, from = items) => from.find((i) => i.source_id === id);

describe('hachimantai adapter', () => {
  it('reads the lifts and courses of both areas', () => {
    expect([count(items, 'lift', 'open'), count(items, 'lift')]).toEqual([1, 7]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([8, 22]);
    expect(find('panorama-センタークワッド')).toMatchObject({ kind: 'lift', status: 'open', sector: 'Panorama', hours: { opens: '08:40', closes: '15:30' } });
    expect(find('panorama-第2ペアリフト')).toMatchObject({ sector: 'Panorama', status: 'closed' });
    expect(find('shimokura-第2ペアリフト')).toMatchObject({ sector: 'Shimokura', status: 'closed' });
    expect(find('shimokura-ホワイトコース')).toMatchObject({ kind: 'run', status: 'open' });
    expect(find('shimokura-シルキーコース')).toMatchObject({ status: 'open', basis: 'partly open' });
  });

  it("doesn't guess at a new state", () => {
    const pages = { ...raw, 'panorama-lifts': raw['panorama-lifts'].replace('◯', '調整中') };
    expect(find('panorama-センタークワッド', parse(pages))).toMatchObject({ status: 'unknown', raw_status: '調整中' });
  });

  it("dates a lift page by its last edit in Japanese time, and doesn't take yesterday's lifts for today's", () => {
    expect(find('panorama-センタークワッド', parse(raw, '2026-12-29'))).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('shimokura-ホワイトコース', parse(raw, '2026-12-29'))).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
    const evening = { ...raw, 'panorama-lifts': raw['panorama-lifts'].replace('2026-12-27T22:10:02', '2026-12-28T22:10:02') };
    expect(find('panorama-センタークワッド', parse(evening, '2026-12-29'))).toMatchObject({ status: 'open' });
  });

  it('gives the latest time of its pages, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T13:58:15');
    expect(() => parse({ ...raw, 'shimokura-courses': '<html></html>' })).toThrow('hachimantai: shimokura-courses');
  });
});
