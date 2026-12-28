import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('schladming');
const raw = loadFixtures('schladming');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('schladming adapter', () => {
  it('reads all seven mountains, with only the runs', () => {
    expect(new Set(items.map((i) => i.sector)).size).toBe(7);
    expect([open(lifts), lifts.length]).toEqual([63, 66]);
    expect([open(runs), runs.length]).toEqual([107, 124]);
    expect(items.some((i) => /Rodelbahn|Skitour|Funslope|Rennstrecke Galsterberg/.test(i.source_name))).toBe(false);
    expect(runs.some((r) => r.source_name === 'Trainingspiste')).toBe(true);
  });

  it('gives every item its own id, also where names repeat', () => {
    expect(new Set(items.map((i) => `${i.kind}:${i.source_id}`)).size).toBe(items.length);
    expect(runs.filter((r) => r.source_name === 'Die Schönste').map((r) => r.source_id).sort()).toEqual([
      'hauser-kaibling: Die Schönste (easy)', 'hauser-kaibling: Die Schönste (hard)',
    ]);
  });

  it('reads closed ones the Intermaps feed had open', () => {
    for (const id of ['Osthang', 'Panorama-Abfahrt', 'Gipfelbahn']) expect(items.find((i) => i.source_id === `hauser-kaibling: ${id}`)?.status).toBe('closed');
  });
});
