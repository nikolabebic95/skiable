import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sugadaira');
const raw = loadFixtures('sugadaira');
const items = adapter.parse(raw, config);
const find = (name: string) => items.find((i) => i.source_name === name);
const count = (sector: string, kind: string, status?: string) => items.filter((i) => i.sector === sector && i.kind === kind && (!status || i.status === status)).length;

describe('sugadaira adapter', () => {
  it('reads the lifts and courses of the three areas', () => {
    expect([count('Pine Beak', 'lift', 'open'), count('Pine Beak', 'lift'), count('Pine Beak', 'run', 'open'), count('Pine Beak', 'run')]).toEqual([3, 6, 2, 26]);
    expect([count('Taro', 'lift', 'open'), count('Taro', 'lift'), count('Taro', 'run', 'open'), count('Taro', 'run')]).toEqual([3, 6, 3, 17]);
    expect([count('Davos', 'lift', 'open'), count('Davos', 'lift'), count('Davos', 'run', 'open'), count('Davos', 'run')]).toEqual([3, 6, 4, 15]);
    expect(find('奥ダボス 初級3')).toMatchObject({ kind: 'run', source_id: '5', status: 'open' });
    expect(find('シュナイダーパノラマ')).toMatchObject({ status: 'open', basis: 'partly open' });
  });

  it('closes what shows as open in a part that is hired by a group', () => {
    expect(find('つばくろ第2ペア')).toMatchObject({ status: 'closed', basis: 'reserved for a group', raw_status: '○' });
    expect(find('つばくろファミリー')).toMatchObject({ status: 'closed', basis: 'reserved for a group' });
    const lifted = adapter.parse({ official: raw.official.replace('貸切', '') }, config);
    expect(lifted.find((i) => i.source_name === 'つばくろ第2ペア')).toMatchObject({ status: 'open' });
  });

  it('fails when the page no longer has states it knows', () => {
    expect(() => adapter.parse({ official: raw.official.replace(/[○×△]/g, '?') }, config)).toThrow('lifts');
  });
});
