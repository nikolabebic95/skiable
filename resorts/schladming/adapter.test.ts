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
    expect([open(lifts), lifts.length]).toEqual([64, 67]);
    expect([open(runs), runs.length]).toEqual([109, 130]);
    expect(items.some((i) => /Rodelbahn|Skitour|Funslope/.test(i.source_name))).toBe(false);
    // Race tracks only where they are pistes on the map
    expect(runs.filter((r) => /^(Trainingspiste|Speedy|.*Rennstrecke.*)$/.test(r.source_name)).map((r) => r.source_id).sort()).toEqual([
      'fageralm: 7 permanente Rennstrecke', 'fageralm: Permanente Rennstrecke', 'fageralm: Speedy',
      'galsterberg: Rennstrecke Galsterberg', 'galsterberg: Trainingspiste',
    ]);
  });

  it('reads the rows without a name', () => {
    expect(runs.filter((r) => /^\d+[a-z]$/i.test(r.source_name)).map((r) => [r.source_id, r.status])).toEqual([
      ['hochwurzen: 37a', 'open'], ['hauser-kaibling: 1A', 'unknown'], ['hauser-kaibling: 3D', 'unknown'],
    ]);
    expect(lifts.find((l) => l.source_name === 'Mitterhausalm II')).toMatchObject({ sector: 'planai', status: 'open' });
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
