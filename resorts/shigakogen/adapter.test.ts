import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('shigakogen');
const raw = loadFixtures('shigakogen');
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(raw.official);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (kind: string, id: string, from = items) => from.find((i) => i.kind === kind && i.source_id === id);

describe('shigakogen adapter', () => {
  it('reads the lifts and courses of every ski area', () => {
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([5, 44, 49]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([8, 102, 110]);
    expect(find('lift', '39')).toMatchObject({ source_name: '焼額山第2高速', status: 'open', sector: '焼額山スキー場', hours: { opens: '08:30', closes: '16:00' } });
    expect(find('run', '39')).toMatchObject({ source_name: 'B2 パノラマインコース', status: 'closed' });
  });

  it('says when a course is only partly open or a lift is about to open', () => {
    expect(find('run', '40')).toMatchObject({ status: 'open' });
    expect(find('run', '40')).not.toHaveProperty('basis');
    expect(find('run', '15-b')).toMatchObject({ source_name: '高天ヶ原マンモスゲレンデ(下部)', status: 'open', basis: 'partly open' });
    expect(find('lift', '21B')).toMatchObject({ status: 'closed', basis: 'being prepared to open' });
  });

  it("counts waiting for the weather as closed, doesn't guess at an irregular lift, and refuses a page without states", () => {
    expect(find('lift', '39', parse(raw.official.replaceAll('運行中', '天候の回復待ち')))).toMatchObject({ status: 'closed', basis: 'waiting for the weather' });
    expect(find('lift', '39', parse(raw.official.replaceAll('運行中', '不定期')))).toMatchObject({ status: 'unknown', raw_status: '不定期' });
    expect(() => parse('<p>メンテナンス中</p>')).toThrow('shigakogen: no lifts');
  });
});
