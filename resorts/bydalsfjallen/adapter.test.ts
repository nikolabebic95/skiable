import { afterEach, describe, expect, it, vi } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('bydalsfjallen');
const raw = loadFixtures('bydalsfjallen');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const open = (list: typeof items) => list.filter((i) => i.status === 'open').length;
const lift = (name: string) => lifts.find((i) => i.source_name === name);
const run = (name: string) => runs.find((i) => i.source_name === name);

afterEach(() => vi.useRealTimers());

// The page of the evening of 2026-12-28.
describe('bydalsfjallen adapter', () => {
  it('reads the lifts and slopes of Bydalen and Gräftåvallen', () => {
    expect([lifts.length, open(lifts), runs.length, open(runs)]).toEqual([16, 10, 55, 21]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
    expect(lift('Lill-Arnes')?.status).toBe('open');
    expect(lift('Toppliften')?.status).toBe('closed');
    expect(run('Ravinen')).toMatchObject({ status: 'open', sector: 'Gräftåvallen' });
  });

  it('reads the hours of the two zones', () => {
    expect(adapter.hours!(raw, config)).toMatchObject([
      { sector: 'Bydalen lågzon', opens: '09:30', closes: '15:00' },
      { sector: 'Bydalen högzon', opens: '10:00', closes: '15:00' },
    ]);
  });

  it('reads when the page was updated', () => {
    vi.useFakeTimers({ now: new Date('2026-12-28T21:00:00Z') });
    const at = (text: string) => adapter.sourceChangedAt!({ official: `<body>Senast uppdaterad: ${text}</body>` }, config);
    expect(at('Idag kl 07:25')).toBe('2026-12-28T07:25:00');
    expect(at('Igår kl 16:05')).toBe('2026-12-27T16:05:00');
    expect(at('26 dec. kl 08:10')).toBe('2026-12-26T08:10:00');
    expect(at('nyss')).toBeUndefined();
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/bydalsfjallen/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
