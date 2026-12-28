import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('unterbaech'), loadResortConfig('unterbaech'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('unterbaech adapter', () => {
  it('reads the lifts and runs of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([10, 11]);
    expect(count('run')).toEqual([5, 25]);
    expect(named('Seefeld - Unter Sänntum')).toEqual([['run', '16786_5', 'open']]);
    expect(named('P1 Piste Dorf')).toEqual([['run', '1433659', 'open'], ['run', '1981781', 'closed']]);
    expect(named('Striggen - Erez')).toEqual([['lift', '1433658_1', 'closed']]);
  });

  it('leaves out another resort\'s chairlift', () => {
    expect(items.filter((i) => /Kaiseregg/.test(i.source_name))).toEqual([]);
  });
});
