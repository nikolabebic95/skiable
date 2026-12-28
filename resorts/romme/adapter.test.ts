import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('romme');
const config = loadResortConfig('romme');
const closed = (name: string, html: string) => html.replace(new RegExp(`<li class="open([^"]*)">(?=.*>${name}<)`), '<li class="$1">');
const byName = (idag: string) => new Map(adapter.parse({ idag }, config).map((i) => [`${i.kind}:${i.source_name}`, i]));

describe('romme adapter', () => {
  it('reads runs and lifts, and gives no number to the two runs that share one', () => {
    const items = byName(raw.idag);
    expect([...items.values()].filter((i) => i.kind === 'run')).toHaveLength(43);
    expect(items.get('run:Mattas gröna')).toMatchObject({ source_id: '34', status: 'open' });
    expect(items.get('run:Calles Kurvor')?.source_id).toBeUndefined();
    expect(items.get('lift:Syd Express')).toMatchObject({ source_id: 'H', status: 'open' });
  });

  it('takes a row that is not marked open as closed, but not when none is and the totals say otherwise', () => {
    const items = byName(closed('Solstinget', raw.idag));
    expect([items.get('run:Solstinget')?.status, items.get('run:Bumerangen')?.status]).toEqual(['closed', 'open']);
    expect(() => byName(raw.idag.replaceAll('class="open', 'class="'))).toThrow('totals');
  });

  it('reads when it was updated and the hours of the day it names', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^\d{4}-12-28T15:02:00$/);
    expect(adapter.hours!(raw, config)).toEqual([{ from: expect.stringMatching(/-12-28$/), to: expect.stringMatching(/-12-28$/), opens: '09:00', closes: '15:00' }]);
  });
});
