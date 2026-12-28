import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('winghills');
const raw = loadFixtures('winghills');
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(raw.official);
const find = (id: string, from = items) => from.find((i) => (i.source_id ?? i.source_name) === id);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('winghills adapter', () => {
  it('reads the lifts and courses', () => {
    expect([count('lift', 'open'), count('lift')]).toEqual([3, 5]);
    expect([count('run', 'open'), count('run')]).toEqual([7, 16]);
    expect(find('ゴンドラ')).toMatchObject({ kind: 'lift', status: 'open', hours: { opens: '09:00', closes: '15:00' } });
    expect(find('B4')).toMatchObject({ kind: 'run', source_name: 'タワーリングダウンヒル・下部', status: 'closed' });
    expect(find('モーグルコース')).toMatchObject({ kind: 'run', status: 'closed' });
  });

  it('takes the triangle for partly open on a course, and leaves it unknown on a lift', () => {
    expect(find('C4')).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(find('クワッドリフトA', parse(raw.official.replace('ic circle', 'ic stoped')))).toMatchObject({ status: 'unknown', raw_status: 'stoped' });
  });

  it('refuses a page without states', () => {
    expect(() => parse('<html></html>')).toThrow('winghills: lifts');
  });
});
