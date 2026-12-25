import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('monterosa');
const raw = loadFixtures('monterosa');
const items = adapter.parse(raw, config);
const count = (sector: string, kind: string, status: string) =>
  items.filter((i) => i.sector === sector && i.kind === kind && i.status === status).length;
const run = (id: string, from = items) => from.find((i) => i.source_id === id);

describe('monterosa adapter', () => {
  it('reads the three villages, on 25 Dec 2026', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(28);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(63);
    expect(count('Champoluc', 'lift', 'open')).toBe(10);
    expect(count('Gressoney-La-Trinité', 'lift', 'open')).toBe(9);
    expect(count('Alagna', 'lift', 'open')).toBe(4);
    expect(run('B1')).toMatchObject({ source_name: 'PISTONE BETTA', status: 'open' });
    expect(run('V1')).toMatchObject({ source_name: 'ALAGNA', status: 'closed' });
  });

  it('calls "Evaluating" and "Open reserved" unknown', () => {
    expect(run('G4')).toMatchObject({ raw_status: 'Evaluating', status: 'unknown' });
    expect(run('C3')).toMatchObject({ raw_status: 'Open reserved', status: 'unknown' });
  });

  it('drops codes that several rows share', () => {
    expect(items.filter((i) => i.source_name.startsWith('JOLANDA parte')).map((i) => i.source_id)).toEqual([undefined, undefined]);
  });

  it('calls both halves of the Fun Slope unknown when they disagree', () => {
    expect([run('B8')?.status, run('B9')?.status]).toEqual(['open', 'open']);
    const gressoney = raw.gressoney.replace(/(>B9<[\s\S]*?)Open/, '$1Closed');
    expect(gressoney).not.toBe(raw.gressoney);
    const changed = adapter.parse({ ...raw, gressoney }, config);
    expect([run('B8', changed)?.status, run('B9', changed)?.status]).toEqual(['unknown', 'unknown']);
  });

  it('takes the oldest update time, month first', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^2026-12-25T/);
    const alagna = raw.alagna.replace(/12\/25\/2026 - \d{2}:\d{2}/g, '12/24/2026 - 08:15');
    expect(adapter.sourceChangedAt!({ ...raw, alagna }, config)).toBe('2026-12-24T08:15:00');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ ...raw, alagna: '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
