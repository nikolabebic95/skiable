import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const { official } = loadFixtures('changbaishanwanda');
const items = adapter.parse({ official });
const item = (kind: string, key: string) => items.find((i) => i.kind === kind && (i.source_id ?? i.source_name) === key);
const open = (kind: string) => items.filter((i) => i.kind === kind && i.status === 'open').length;

describe('changbaishanwanda adapter', () => {
  it('reads every lift and run, with the magic carpets as lifts', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(8);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(31);
    expect(open('lift')).toBe(5);
    expect(open('run')).toBe(21);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it("takes a lift's hours from its own column, and none for a closed one", () => {
    expect(item('lift', 'S')).toMatchObject({ source_name: '帅索缆车（吊箱）', status: 'open', hours: { opens: '09:00', closes: '15:00' } });
    expect(item('lift', 'G')).toMatchObject({ status: 'open', hours: { opens: '08:00', closes: '16:00' } });
    expect(item('lift', 'SN')?.status).toBe('closed');
    expect(item('lift', 'SN')).not.toHaveProperty('hours');
  });

  it('keeps run S apart from lift S, and gives only real codes as ids', () => {
    expect(item('run', 'S')).toMatchObject({ source_name: '统帅', status: 'open' });
    expect(item('run', 'S5')).toMatchObject({ source_name: '将帅道', status: 'closed' });
    expect(item('run', '小镇初级区')).toMatchObject({ status: 'open' });
    expect(items.filter((i) => i.source_name === '大将军道').map((i) => i.source_id)).toEqual(['G1']);
  });

  it("doesn't guess a state it doesn't know, and refuses a page without states", () => {
    const changed = official.replace('data-open="1" data-num="G4"', 'data-open="2" data-num="G4"');
    expect(adapter.parse({ official: changed }).find((i) => i.source_id === 'G4')?.status).toBe('unknown');
    expect(() => adapter.parse({ official: '<html></html>' })).toThrow('no lifts with a known state');
    expect(() => adapter.parse({ official: official.replaceAll('scroll-table', 'other') })).toThrow('no runs with a known state');
  });
});
