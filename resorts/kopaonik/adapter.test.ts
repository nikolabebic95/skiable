import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kopaonik');
const items = adapter.parse(loadFixtures('kopaonik'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);
const lift = (name: string) => lifts.find((l) => l.source_name === name);

describe('kopaonik adapter', () => {
  it('parses all lifts and runs, excluding attractions and nordic', () => {
    expect(lifts).toHaveLength(24);
    expect(runs).toHaveLength(80);
    expect(runs.filter((r) => r.source_id)).toHaveLength(49);
    for (const name of ['Bob na šinama', 'Zipline', 'Tjubing', 'Dečji park', 'Avantura park', 'Staza za nordijsko skijanje']) {
      expect(items.find((i) => i.source_name === name)).toBeUndefined();
    }
  });

  it('reports a partially open resort (early December)', () => {
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(7);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(17);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items', () => {
    expect(lift('Pančićev vrh')).toMatchObject({ status: 'open', raw_status: 'Da' });
    expect(lift('Sunčana dolina')).toMatchObject({ status: 'closed', raw_status: 'Ne' });
    expect(lift('Brzeće-Mali karaman')?.status).toBe('closed');
    expect(run('4b')).toMatchObject({ source_name: 'Pančićev vrh', status: 'open', sector: 'Pančićev vrh' });
    expect(run('4')?.status).toBe('closed');
    expect(run('7c')?.status).toBe('open');
    expect(run('13f')).toMatchObject({ source_name: 'Gobelja', status: 'closed' }); // "13f f.ride"
    expect(run('5a')?.source_name).toBe('Treska'); // source writes "5а" with a Cyrillic а
    expect(run('5')?.source_name).toBe('Треска');
  });

  it('parses ski roads without a source_id, since their numbers repeat run numbers', () => {
    const roads = runs.filter((r) => r.sector === 'Ski putevi');
    expect(roads).toHaveLength(30);
    expect(roads.every((r) => r.source_id === undefined)).toBe(true);
    expect(roads.find((r) => r.source_name === 'Malo jezero – Krst')).toMatchObject({ status: 'open', raw_status: 'Da' });
    expect(roads.find((r) => r.source_name === 'Crvena Duboka-Mašinac')?.status).toBe('closed');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ skijalista: '<html><body>nope</body></html>' }, config)).toThrow(/kopaonik/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});

describe('kopaonik hours', () => {
  const hc = loadResortConfig('kopaonik');
  const hraw = loadFixtures('kopaonik');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads the hours column', () => {
    expect(hours('Malo jezero')).toEqual({ opens: '09:00', closes: '15:30' });
    expect(withHours('lift')).toBe(7);
  });
});
