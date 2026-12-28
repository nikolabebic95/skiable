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

/** The feed with the state of every lift but each area's first replaced: a feed with only unknown states is refused. */
const withLiftState = (status: number) => {
  const areas = JSON.parse(raw.official) as { lift: { status: number }[] }[];
  for (const area of areas) for (const lift of area.lift.slice(1)) lift.status = status;
  return parse(JSON.stringify(areas));
};

describe('shigakogen adapter', () => {
  it('reads the lifts and courses of every ski area', () => {
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([12, 37, 49]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([29, 81, 110]);
    expect(find('lift', '36')).toMatchObject({ source_name: '焼額山第1ゴンドラ', status: 'open', sector: '焼額山スキー場', hours: { opens: '08:30' } });
    expect(find('lift', '40')).not.toHaveProperty('hours');
    expect(find('run', '39')).toMatchObject({ source_name: 'B2 パノラマインコース', status: 'closed', raw_status: '滑走不可' });
  });

  it('says when a course is only partly open or a lift is about to open', () => {
    expect(find('run', '15-b')).toMatchObject({ source_name: '高天ヶ原マンモスゲレンデ(下部)', status: 'open' });
    expect(find('run', '15-b')).not.toHaveProperty('basis');
    expect(find('run', '14')).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(find('lift', '21B')).toMatchObject({ status: 'closed', basis: 'being prepared to open' });
  });

  it("counts waiting for the weather as closed, doesn't guess at a new state, and refuses a feed without states", () => {
    expect(find('lift', '37', withLiftState(5))).toMatchObject({ status: 'closed', basis: 'waiting for the weather' });
    expect(find('lift', '37', withLiftState(9))).toMatchObject({ status: 'unknown', raw_status: '9' });
    expect(() => parse('[]')).toThrow('shigakogen: no lifts');
  });
});
