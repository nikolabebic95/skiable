import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('stevenspass');
const raw = loadFixtures('stevenspass');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('stevenspass adapter', () => {
  it('agrees with the totals the page itself shows', () => {
    expect([count('run', 'open'), count('run')]).toEqual([43, 49]);
    expect([count('lift', 'open'), count('lift')]).toEqual([11, 14]);
  });

  it("doesn't keep the backside open for night skiing", () => {
    expect(adapter.hours!(raw, config)).toEqual([
      { opens: '09:00', closes: '22:00', note: 'after dark only on lit runs' },
      { opens: '09:30', closes: '15:15', sector: 'Mill Valley' },
    ]);
    expect(find('Gemini')?.sector).toBe('Mill Valley');
  });
});
