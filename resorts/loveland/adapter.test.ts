import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('loveland');
const raw = loadFixtures('loveland');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('loveland adapter', () => {
  it('counts the lifts and trails like the resort does, with a trail listed under two lifts once', () => {
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([6, 4, 10]);
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([18, 76, 94]);
    expect(items.filter((i) => i.source_name === 'All Smiles')).toHaveLength(1);
  });

  it('reads a lift from its heading, however it is spaced', () => {
    expect(find('Lift 7')).toMatchObject({ kind: 'lift', status: 'open' }); // "Lift 7 -OPEN"
    expect(find('PTARMIGAN LIFT')).toMatchObject({ kind: 'lift', status: 'closed' });
  });

  it('has no state for the South Chutes when they differ, and leaves the North Chutes alone', () => {
    const changed = raw.official.replace(/icon_closed\.png((?:(?!<tr)[\s\S])*?South Chute # 1)/, 'icon_open.png$1');
    const chutes = adapter.parse({ official: changed }, config).filter((i) => /^(North|South) Chutes?\b/.test(i.source_name));
    expect(chutes.filter((i) => i.source_name.startsWith('South')).map((i) => i.status)).toEqual(['unknown', 'unknown', 'unknown']);
    expect(chutes.filter((i) => i.source_name.startsWith('North')).map((i) => i.status)).toEqual(['closed', 'closed', 'closed']);
  });

  it("doesn't guess at a state it doesn't know, and refuses a page without the tables", () => {
    const odd = adapter.parse({ official: raw.official.replace('Lift 2 - OPEN', 'Lift 2 - ON HOLD').replaceAll('icon_closed.png', 'icon_hold.png') }, config);
    expect(odd.find((i) => i.source_name === 'Lift 2')).toMatchObject({ status: 'unknown', raw_status: 'ON HOLD' });
    expect(odd.filter((i) => i.kind === 'run' && i.status === 'unknown')).toHaveLength(76);
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('loveland: no runs');
  });
});
