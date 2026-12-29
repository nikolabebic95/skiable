import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { ItemStatus } from '../../scripts/lib/types.ts';

const config = loadResortConfig('ebenalp');
const raw = loadFixtures('ebenalp');
const items = adapter.parse(raw, config);
const names = (kind: string, status: ItemStatus) => items.filter((i) => i.kind === kind && i.status === status).map((i) => (i.source_id ? `${i.source_id} ${i.source_name}` : i.source_name));

describe('ebenalp adapter', () => {
  it('reads the lifts and runs', () => {
    expect(names('lift', 'open')).toEqual(['Seilbahn', 'Skilift Gartenwald', 'Übungsplatz Ebenalp', 'Skilift Chlus', 'Skilift Horn', 'Kinderland Horn']);
    expect(names('lift', 'closed')).toEqual(['Beginner Funpark Horn']);
    expect(names('run', 'open')).toEqual(['1 Horn', '2 KB-Piste', '3 Heidi & Gigi Piste', '6 Gartenwald', '10 Chlus']);
    expect(names('run', 'closed')).toEqual(['5 Talabfahrt', '7 Schneise', '9 Gartenhüsli']);
  });

  it('has no state for the runs the page shows none for', () => {
    expect(names('run', 'unknown')).toEqual(['4 Obere Eugst', '8 Ebenalp']);
  });

  it('reads the hours, with the drag lifts\' own', () => {
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '08:45', closes: '16:45' }]);
    expect(items.filter((i) => i.hours).map((i) => [i.source_name, i.hours!.closes])).toEqual([['Skilift Gartenwald', '16:15'], ['Skilift Chlus', '16:15'], ['Skilift Horn', '16:15']]);
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow();
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
