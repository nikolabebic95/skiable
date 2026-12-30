import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('granddomaine');
const raw = loadFixtures('granddomaine');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('granddomaine adapter', () => {
  it('reads the runs and lifts of both stations', () => {
    expect([count('run', 'open'), count('run')]).toEqual([32, 98]);
    expect([count('lift', 'open'), count('lift')]).toEqual([2, 46]);
    expect(new Set(items.map((i) => i.sector))).toEqual(new Set(['Saint François Longchamp', 'Valmorel']));
  });

  it('gives lifts their hours, except the village gondola', () => {
    expect(items.find((i) => i.source_name === 'TC PLANCHAMP')?.hours).toEqual({ opens: '09:00', closes: '16:45' });
    expect(items.find((i) => i.source_name === 'TELEBOURG')?.hours).toBeUndefined();
  });

  it('keeps the states of the two runs that share a line on the map while one is open', () => {
    const names = ["L'Emeraude", 'Variante Soleil'];
    const [emeraude, variante] = names.map((name) => JSON.parse(raw.lumiplay_names).items.find((i: any) => i.data.name === name).data.id);
    const states = JSON.parse(raw.lumiplay);
    for (const i of states.items) if (i.id === emeraude || i.id === variante) i.openingStatus = i.id === emeraude ? 'OPEN' : 'CLOSED';
    const changed = adapter.parse({ ...raw, lumiplay: JSON.stringify(states) }, config);
    expect(names.map((name) => changed.find((i) => i.source_name === name)?.status)).toEqual(['open', 'closed']);
  });
});
