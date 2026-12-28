import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('mtkosha');
const raw = loadFixtures('mtkosha');
const count = (items: SourceItem[], kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const parse = (official = raw.official, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const find = (id: string, from = parse()) => from.find((i) => i.source_id === id);

describe('mtkosha adapter', () => {
  it('reads the lifts and courses of both areas, and tells lifts with the same name apart', () => {
    const items = parse();
    expect([count(items, 'lift', 'open'), count(items, 'lift')]).toEqual([3, 8]);
    expect([count(items, 'run', 'open'), count(items, 'run')]).toEqual([5, 23]);
    expect(find('takaifuji-第5ペアリフト')).toMatchObject({ source_name: '第5ペアリフト', status: 'closed', sector: 'X-JAM Takaifuji' });
    expect(find('yomase-第5ペアリフト')).toMatchObject({ source_name: '第5ペアリフト', status: 'open', sector: 'Yomase Onsen' });
    expect(find('yomase-乙女コース')).toMatchObject({ kind: 'run', status: 'open', sector: 'Yomase Onsen' });
  });

  it('takes a lift on hold as closed, and doesn\'t guess at a new state', () => {
    const withLift = (state: string) => parse(raw.official.replace('第1ペアリフト <p>〇', `第1ペアリフト <p>${state}`));
    expect(find('takaifuji-第1ペアリフト', withLift('△'))).toMatchObject({ status: 'closed', basis: 'on hold' });
    expect(find('takaifuji-第1ペアリフト', withLift('?'))).toMatchObject({ status: 'unknown', raw_status: '?' });
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(raw.official, '2026-12-30');
    expect(find('yomase-第5ペアリフト', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-29' });
    expect(find('yomase-乙女コース', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-29' });
  });

  it('gives the time of the last change, and refuses a page without both areas', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-29T07:14:00');
    expect(() => parse('<html></html>')).toThrow('mtkosha: 0 areas under LIFT');
  });
});
