import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('engstligenalp'), loadResortConfig('engstligenalp'));
const count = (kind: string) => [items.filter((i) => i.kind === kind && i.status === 'open').length, items.filter((i) => i.kind === kind).length];
const ids = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.source_id).sort();
const named = (name: string) => items.filter((i) => i.source_name === name).map((i) => [i.kind, i.source_id, i.status]);

describe('engstligenalp adapter', () => {
  it('reads only its own lifts and runs, as of 28 Dec 2026', () => {
    expect(count('lift')).toEqual([8, 8]);
    expect(count('run')).toEqual([7, 10]);
    // 111 and 112 are Elsigenalp's numbers too.
    expect(ids('run')).toEqual(['100', '101', '102', '103', '104', '105', '106', '107', '111', '112']);
    expect(named('Kinderpiste')).toEqual([['run', '111', 'open']]);
    expect(named('Gollet')).toEqual([['run', '104', 'closed']]);
  });
});
