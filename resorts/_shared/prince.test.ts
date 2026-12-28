import { describe, expect, it } from 'vitest';
import { princeAdapter } from './prince.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'Asia/Tokyo' } as ResortConfig;

type Item = [code: string, name: string, picture: string, hours?: string];
const tab = (kind: 'course' | 'lift', items: Item[], area = 'コース一覧') =>
  `<div class="${kind}-tab-cont"><h3>${area}</h3><div class="cf">${items
    .map(
      ([code, name, picture, hours]) =>
        `<div class="cont"><a href="#"><div class="body"><div class="top"><p class="name"><span class="num">${code}</span>${name}</p><p class="status"><img src="/img/ski_status_${picture}_02.png"></p></div><p class="data">${hours ? `営業時間 ${hours} 種類 2人乗り` : ''}</p></div></a></div>`,
    )
    .join('\r\n')}</div></div>`;
const RUN: Item = ['Z9', 'Other', 'open'];
const LIFT: Item = ['Z', 'Other', 'open'];
const page = (runs: Item[], lifts: Item[] = [], area?: string) => tab('course', [...runs, RUN], area) + tab('lift', [...lifts, LIFT]);
const parse = (html: string) => princeAdapter().parse({ official: html }, config);

describe('Prince Snow Resorts adapter', () => {
  it.each([
    ['open', { status: 'open' }, { status: 'open' }],
    ['part', { status: 'open', basis: 'partly open' }, { status: 'closed', basis: 'being prepared to open' }],
    ['close', { status: 'closed' }, { status: 'closed' }],
    ['new', { status: 'unknown', raw_status: 'new' }, { status: 'unknown', raw_status: 'new' }],
  ])('reads the picture "%s" of a course and of a lift', (picture, run, lift) => {
    const items = parse(page([['A1', '大会バーン', picture]], [['A', 'ゴンドラ', picture]]));
    expect(items.find((i) => i.source_id === 'A1')).toMatchObject({ kind: 'run', source_name: '大会バーン', ...run });
    expect(items.find((i) => i.source_id === 'A')).toMatchObject({ kind: 'lift', source_name: 'ゴンドラ', ...lift });
  });

  it('takes the code from the name where the box only counts the rows, and none where there is none', () => {
    const items = parse(page([['3', 'F4コース', 'open'], ['4', 'プレミアムゾーン', 'close']], [], '北の峰ZONE'));
    expect(items[0]).toMatchObject({ source_id: 'F4', sector: '北の峰ZONE' });
    expect(items[1]).toMatchObject({ source_name: 'プレミアムゾーン', status: 'closed' });
    expect(items[1]).not.toHaveProperty('source_id');
  });

  it.each([
    ['8:30A.M.〜3:20P.M.', { opens: '08:30', closes: '15:20' }],
    ['9:00A.M..〜3:20P.M', { opens: '09:00', closes: '15:20' }],
    ['9:00A.M.〜0:00P.M./1:00P.M.〜3:30P.M.', { opens: '09:00', closes: '15:30', note: 'closed 12:00–13:00' }],
    ['8:30A.M.〜7:30P.M.(平日は6:00P.M.)', { opens: '08:30', closes: '19:30', note: 'until 18:00 on weekdays' }],
    ['8:00A.M.〜4:00P.M.(上り最終2:00P.M.)', { opens: '08:00', closes: '16:00', last_ascent: '14:00' }],
    ['A.M.〜P.M.', undefined],
  ])('reads the lift hours "%s"', (text, hours) => {
    expect(parse(page([], [['A', 'ゴンドラ', 'open', text]])).find((i) => i.source_id === 'A')?.hours).toEqual(hours);
  });

  it('puts the page in front of the codes when a resort has several', () => {
    const items = princeAdapter(['naeba', 'kagura']).parse({ naeba: page([]), kagura: page([]) }, config);
    expect(items.map((i) => i.source_id)).toEqual(['naeba Z9', 'naeba Z', 'kagura Z9', 'kagura Z']);
  });

  it('refuses a page without states, such as a bot check, and a missing one', () => {
    expect(() => parse('<html><iframe src="/_Incapsula_Resource"></iframe></html>')).toThrow('test: no runs with a state');
    expect(() => parse(tab('course', [RUN]) + tab('lift', [['A', 'ゴンドラ', 'new']]))).toThrow('test: no lifts with a state');
    expect(() => princeAdapter(['naeba', 'kagura']).parse({ naeba: page([]) }, config)).toThrow('test: missing "kagura" response');
  });
});
