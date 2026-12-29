import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const items = adapter.parse(loadFixtures('pyhaluosto'));
const count = (kind: string, sector: string) => {
  const states = items.filter((i) => i.kind === kind && i.sector === sector).map((i) => i.status);
  return Object.fromEntries([...new Set(states)].map((s) => [s, states.filter((x) => x === s).length]));
};
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('pyhaluosto adapter', () => {
  it("keeps the two fells' slopes and lifts apart, without huts and hotels", () => {
    expect([count('run', 'Pyhä'), count('lift', 'Pyhä')]).toEqual([{ open: 7, closed: 11 }, { open: 6, closed: 3 }]);
    expect([count('run', 'Luosto'), count('lift', 'Luosto')]).toEqual([{ open: 4, closed: 10 }, { open: 3, closed: 1 }]);
    expect(find('run', 'pyha-1')).toMatchObject({ source_name: 'Kultakeron rinteet', status: 'closed', sector: 'Pyhä' });
    expect(find('run', 'luosto-5')).toMatchObject({ source_name: 'Välirinne', status: 'open', sector: 'Luosto' });
  });
});
