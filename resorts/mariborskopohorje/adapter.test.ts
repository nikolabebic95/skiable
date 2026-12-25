import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('mariborskopohorje');
const items = adapter.parse(loadFixtures('mariborskopohorje'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('mariborskopohorje adapter', () => {
  it('reads every lift and run, without the bike park', () => {
    expect([open(lifts), lifts.length]).toEqual([7, 16]);
    expect([open(runs), runs.length]).toEqual([3, 25]);
  });

  it('leaves a run unknown when its notice opens only a part of it', () => {
    const status = (name: string) => runs.find((r) => r.source_name === name)?.status;
    expect(status('Turistična proga')).toBe('unknown'); // "je odprta do spodnje postaje sedežnice Sleme"
    expect(status('Šolska proga')).toBe('unknown'); // "Odprt le predel otroškega poligona"
    expect(status('Ruški smuk')).toBe('open');
  });

  it('throws on a page without the lists', () => {
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/mariborskopohorje/);
  });
});
