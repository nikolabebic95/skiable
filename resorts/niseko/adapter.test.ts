import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('niseko');
const raw = loadFixtures('niseko');
const items = adapter.parse(raw, config);
const find = (kind: string, name: string, from = items) => from.find((i) => i.kind === kind && i.source_name === name);

describe('niseko adapter', () => {
  it('reads the lifts of all four areas, and the courses without the hidden ones and those of Annupuri', () => {
    const count = (kind: string, sector: string) => items.filter((i) => i.kind === kind && i.sector === sector).length;
    expect(['Annupuri', 'Niseko Village', 'Grand Hirafu', 'Hanazono'].map((s) => [count('lift', s), count('run', s)])).toEqual([
      [6, 0],
      [8, 28],
      [9, 22],
      [4, 12],
    ]);
    expect(items.filter((i) => i.source_name.includes('非表示'))).toEqual([]);
  });

  it("drops the number on Grand Hirafu's map from the name", () => {
    expect(items.find((i) => i.source_id === '904')).toMatchObject({ source_name: 'ファミリーコース', status: 'closed', source_key: 'courses_390' });
  });

  it('reports only failed sources, not the courses it leaves out', () => {
    const failed: string[] = [];
    const rest = adapter.parse({ ...raw, lifts_379: '<html>' }, config, (key) => failed.push(key));
    expect(failed).toEqual(['lifts_379']);
    expect(rest).toHaveLength(items.length - 4);
  });
});
