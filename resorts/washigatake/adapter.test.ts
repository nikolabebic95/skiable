import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('washigatake');
const raw = loadFixtures('washigatake');
const items = adapter.parse(raw, config, undefined, '2026-12-29');
const find = (name: string) => items.find((i) => i.source_name === name);
const count = (sector: string, kind: string, status?: string) => items.filter((i) => i.sector === sector && i.kind === kind && (!status || i.status === status)).length;

describe('washigatake adapter', () => {
  it('reads both resorts, whose pages have their columns in different places', () => {
    expect([count('Washigatake', 'lift', 'open'), count('Washigatake', 'lift')]).toEqual([3, 5]);
    expect([count('Washigatake', 'run', 'open'), count('Washigatake', 'run')]).toEqual([7, 7]);
    expect([count('White Pia Takasu', 'lift', 'open'), count('White Pia Takasu', 'lift')]).toEqual([1, 4]);
    expect([count('White Pia Takasu', 'run', 'open'), count('White Pia Takasu', 'run')]).toEqual([2, 15]);
    expect(find('エコーぺア')).toMatchObject({ status: 'open', hours: { opens: '07:00', closes: '16:30' } });
    expect(find('アルファクワッド')).not.toHaveProperty('hours');
  });

  it("says that White Pia doesn't date its page", () => {
    expect(adapter.sourceChangedAt(raw)).toBe('2026-12-29T05:51:00');
    expect(adapter.undatedPart).toBe('White Pia Takasu');
  });
});
