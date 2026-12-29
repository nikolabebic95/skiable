import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import grimentzzinal from '../grimentzzinal/adapter.ts';
import { mapItems, sourceItems } from '../_shared/infosnow.ts';

const items = adapter.parse(loadFixtures('vercorin'), loadResortConfig('vercorin'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('vercorin adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([9, 9]);
    expect(count('run')).toEqual([9, 13]);
    expect(named('Mont Major')).toEqual([['lift', 'E', 'open']]);
    expect(named('Bisse')).toEqual([['run', '12', 'closed'], ['run', '13', 'closed']]);
    expect(named('Sigeroulaz - Vercorin')).toEqual([['run', '9', 'closed']]);
  });

  it('shares the map with Grimentz-Zinal, and leaves nothing out', () => {
    const raw = loadFixtures('vercorin');
    const both = [...items, ...grimentzzinal.parse(raw, loadResortConfig('grimentzzinal'))].map((i) => `${i.kind} ${i.source_name} ${i.status}`);
    expect(both.sort()).toEqual(sourceItems(mapItems(raw.infosnow)).map((i) => `${i.kind} ${i.source_name} ${i.status}`).sort());
  });
});
