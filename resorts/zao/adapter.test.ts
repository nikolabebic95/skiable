import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('zao');
const raw = loadFixtures('zao');
const parse = (change: (page: string) => string = (page) => page) => adapter.parse({ lifts: change(raw.lifts), courses: change(raw.courses) }, config);
const items = parse();
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('zao adapter', () => {
  it('reads the lifts and runs', () => {
    expect([count('lift', 'closed'), count('lift')]).toEqual([26, 26]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([10, 14, 24]);
    expect(find('蔵王ロープウェイ山頂線')).toMatchObject({ source_id: '2', status: 'closed', basis: 'closed for the day', hours: { opens: '08:45', closes: '15:15' } });
    expect(find('横倉ペア')).toMatchObject({ source_id: '23', status: 'closed', raw_status: '運休中' });
    expect(find('横倉ペア')).not.toHaveProperty('hours');
    expect(find('連絡コース')).toMatchObject({ status: 'open' });
    expect(find('連絡コース')).not.toHaveProperty('basis');
  });

  it('says when a run is only partly open, however the page puts it', () => {
    expect(find('上の台ゲレンデ')).toMatchObject({ status: 'open', basis: 'partly open', raw_status: '営業中 一部滑走可' });
    expect(find('樹氷原コース')).toMatchObject({ status: 'open', basis: 'partly open', raw_status: '営業中 一部滑走不可' });
  });

  it("knows a running lift, and doesn't guess at a new state", () => {
    const ropeway = (state: string) => find('蔵王ロープウェイ山麓線', parse((page) => page.replace('本日営業終了', state)));
    expect(ropeway('運行中')).toMatchObject({ status: 'open' });
    expect(ropeway('運転見合わせ')).toMatchObject({ status: 'closed', basis: 'temporarily stopped' });
    expect(ropeway('準備')).toMatchObject({ status: 'unknown', raw_status: '準備' });
    expect(() => parse(() => '<html></html>')).toThrow('zao: lifts');
  });
});
