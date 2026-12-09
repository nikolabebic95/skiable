import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('livigno');
const raw = loadFixtures('livigno');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');
const lift = (id: string) => lifts.find((i) => i.source_id === id);
const run = (name: string) => runs.find((i) => i.source_name === name);

describe('livigno adapter', () => {
  it('parses every lift with its official number', () => {
    expect(lifts).toHaveLength(31);
    expect(lifts.every((i) => i.source_id)).toBe(true);
    expect(new Set(lifts.map((i) => i.source_id)).size).toBe(31);
    // Two lifts share the name San Rocco; the number tells them apart.
    expect(lift('17A')).toMatchObject({ source_name: 'SAN ROCCO' });
    expect(lift('17B')).toMatchObject({ source_name: 'SAN ROCCO' });
    expect(lift('4')?.source_name).toBe('VALFIN-M.DELLA NEVE'); // "(Aperto)" dropped from the title
  });

  it('maps the current and seasonal status (10 Dec 2026)', () => {
    expect(lifts.filter((i) => i.status === 'open')).toHaveLength(27);
    expect(lift('14')).toMatchObject({ source_name: 'FEDERIA', status: 'open', raw_status: 'Aperto' });
    expect(lift('16')).toMatchObject({ source_name: 'ALTAVISTA', status: 'closed', raw_status: 'Chiuso temporaneamente' });
    expect(['2', '9', '10'].map((id) => lift(id)?.status)).toEqual(['closed', 'closed', 'closed']);
  });

  it('treats a lift closed for the season as closed whatever its current status', () => {
    const html = raw.lifts.replace(
      /(FEDERIA[\s\S]*?Stato stagionale:<\/strong> <span class="circle-status \w+">)Aperto/,
      '$1Chiuso',
    );
    expect(adapter.parse({ lifts: html }, config).find((i) => i.source_id === '14')?.status).toBe('closed');
  });

  it("gives each lift its own hours", () => {
    expect(lift('14')?.hours).toEqual({ opens: '08:30', closes: '16:30' });
    expect(lift('11')?.hours).toEqual({ opens: '09:00', closes: '17:00' });
  });

  it('lists every slope once, with the lifts that serve it', () => {
    expect(runs).toHaveLength(74);
    expect(new Set(runs.map((r) => r.source_name)).size).toBe(74);
    expect(run('Cassana')).toMatchObject({ raw_status: 'served by lifts 29a, 30', basis: 'from its lifts 29a, 30' });
  });

  it('opens a slope when any of its lifts is open', () => {
    expect(run('Federia destra')?.status).toBe('open'); // lift 14 open
    expect(run('Palipert Nord')?.status).toBe('closed'); // lift 9 closed
    expect(run('Femminile')?.status).toBe('closed'); // lift 16 closed
    expect(run('Blesaccia II')?.status).toBe('open'); // lift 16 closed, 11 open
  });

  it('runs without the slopes page still parse the lifts', () => {
    expect(adapter.parse({ lifts: raw.lifts }, config).every((i) => i.kind === 'lift')).toBe(true);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ lifts: '<html><body>nope</body></html>' }, config)).toThrow(/livigno/);
    expect(() => adapter.parse({ lifts: raw.lifts, slopes: '<html></html>' }, config)).toThrow(/0 slopes/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
