import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kitzsteinhorn');
const items = adapter.parse(loadFixtures('kitzsteinhorn'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);
const lift = (name: string) => lifts.find((l) => l.source_name === name);

describe('kitzsteinhorn adapter', () => {
  it('parses lifts and runs of Kitzsteinhorn and Maiskogel, excluding routes', () => {
    expect(lifts).toHaveLength(23);
    expect(runs).toHaveLength(33);
    expect(runs.every((r) => r.source_id)).toBe(true);
    expect(items.find((i) => /Maisi Flitzer|Maisi Park|Skitour|Winterwanderweg/.test(i.source_name))).toBeUndefined();
  });

  it('reports a partially open resort (early December)', () => {
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(16);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(12);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items with sectors', () => {
    expect(lift('Gletscherjet 1')).toMatchObject({ status: 'open', sector: 'Kitzsteinhorn' });
    expect(lift('Schmiedingerbahn')).toMatchObject({ status: 'closed', sector: 'Kitzsteinhorn' });
    expect(lift('MK Maiskogelbahn')).toMatchObject({ status: 'open', sector: 'Maiskogel' });
    expect(lift('Almbahn')).toMatchObject({ status: 'closed', sector: 'Maiskogel' });
    expect(run('1a')).toMatchObject({ source_name: '1a Magnetköpflpiste', status: 'open', sector: 'Kitzsteinhorn' });
    expect(run('10a')?.status).toBe('closed');
    expect(run('X1')).toMatchObject({ source_name: 'X1 ICE AGE', status: 'closed' });
    expect(run('33')).toMatchObject({ source_name: '33 Schaufelberg Abfahrt', status: 'closed', sector: 'Maiskogel' });
  });

  it('maps intermaps status codes', () => {
    const lift = (status: string) => JSON.stringify({ lifts: [{ status, popup: { title: 'L' } }], slopes: [{ status: 'open', popup: { title: '1 R' } }] });
    const statusOf = (s: string) => adapter.parse({ intermaps: lift(s) }, config).find((i) => i.kind === 'lift')?.status;
    expect(statusOf('in_preparation')).toBe('closed');
    expect(statusOf('unknown')).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ intermaps: '<html>nope</html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});

describe('kitzsteinhorn hours', () => {
  const hc = loadResortConfig('kitzsteinhorn');
  const hraw = loadFixtures('kitzsteinhorn');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('takes lift hours and last ascents from the optional hours page', () => {
    expect(hours('Panoramabahn')).toEqual({ opens: '08:15', closes: '16:30', last_ascent: '15:30' });
    expect(hours('Gletscherjet 3')).toEqual({ opens: '09:00', closes: '15:40', last_ascent: '15:40' });
    expect(hours('3K K-onnection')?.note).toMatch(/shuttle/);
    expect(hours('Sonnenkarbahn 2')).toBeUndefined();
    expect(withHours('lift')).toBe(16);
  });

  it('works without the hours page', () => {
    expect(adapter.parse({ intermaps: hraw.intermaps }, hc).some((i) => i.hours)).toBe(false);
  });
});
