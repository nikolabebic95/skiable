import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('appi');
const raw = loadFixtures('appi');
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(raw.official);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (kind: string, id: string, from = items) => from.find((i) => i.kind === kind && i.source_id === id);

describe('appi adapter', () => {
  it('reads the runs, and the lifts from the list and the map', () => {
    expect([count('lift', 'closed'), count('lift')]).toEqual([8, 8]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([15, 36, 51]);
    expect(find('lift', '07')).toMatchObject({ source_name: '安比ゴンドラ', status: 'closed', basis: 'closed for the day', hours: { opens: '08:30', closes: '15:00' } });
    expect(find('lift', '02')).toMatchObject({ source_name: 'ザイラークワッド', status: 'closed', raw_status: '-' });
    expect(find('lift', '09')).toMatchObject({ source_name: 'セントラル第3リフト', status: 'closed', raw_status: '09_s.gif' });
    expect(find('run', '01')).toMatchObject({ source_name: 'ハヤブサコース 上部', status: 'open' });
    expect(find('run', '57')).toMatchObject({ source_name: '西森アタック', status: 'closed' });
  });

  it("knows the list's other states, and doesn't guess at a new one", () => {
    const gondola = (state: string) => find('lift', '07', parse(raw.official.replace('class="end"', `class="${state}"`)));
    expect(gondola('operating')).toMatchObject({ status: 'open' });
    expect(gondola('standby')).toMatchObject({ status: 'closed', basis: 'waiting to start' });
    expect(gondola('closed')).toMatchObject({ status: 'closed', basis: 'temporarily stopped' });
    expect(gondola('new')).toMatchObject({ status: 'unknown', raw_status: 'new' });
    expect(find('run', '01', parse(raw.official.replace('01_o.png', '01_x.png')))).toMatchObject({ status: 'unknown', raw_status: '01_x.png' });
    expect(find('lift', '09', parse(raw.official.replace('09_s.gif', '09_o.gif')))).toMatchObject({ status: 'unknown' });
  });

  it('gives the time of the last change, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^\d{4}-12-29T04:00:00$/);
    expect(() => parse('<html></html>')).toThrow('appi: lifts');
  });
});
