import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('gastein');
const items = adapter.parse(loadFixtures('gastein'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;

describe('gastein adapter', () => {
  it('reads our lifts and runs, without Dorfgastein and Großarltal', () => {
    expect([open(lifts), lifts.length]).toEqual([19, 22]);
    expect([open(runs), runs.length]).toEqual([0, 43]);
    for (const name of ['Gipfelbahn Fulseck I', 'Skiroute Kreuzkogel', 'Finstergrube']) {
      expect(items.find((i) => i.source_name === name)).toBeUndefined();
    }
  });

  it('reads numbers, names, states and hours', () => {
    expect(runs.find((r) => r.source_id === 'B18a')).toMatchObject({ source_name: 'Sender', status: 'closed' });
    expect(lifts.find((l) => l.source_name === 'Schlosshochalmlift')?.status).toBe('closed');
    expect(lifts.find((l) => l.source_name === 'Weitmoser')).toMatchObject({ status: 'open', hours: { opens: '09:00', closes: '15:30' } });
  });

  it('throws on a page without the lists', () => {
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/gastein/);
  });
});
