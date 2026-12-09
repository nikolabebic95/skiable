import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('saalbach');
const items = adapter.parse(loadFixtures('saalbach'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && i.source_id === id);

describe('saalbach adapter', () => {
  it('parses all runs and lifts of the Skicircus', () => {
    expect(runs).toHaveLength(159);
    expect(lifts).toHaveLength(73);
  });

  it('reports a partially open area (December fixture)', () => {
    for (const list of [runs, lifts]) {
      expect(list.some((i) => i.status === 'open')).toBe(true);
      expect(list.some((i) => i.status === 'closed')).toBe(true);
    }
    expect(runs.filter((i) => i.status === 'open')).toHaveLength(72);
    expect(lifts.filter((i) => i.status === 'open')).toHaveLength(52);
  });

  it('splits lift codes from names and assigns sectors', () => {
    expect(find('lift', 'B1')).toMatchObject({ source_name: '12er KOGEL I', status: 'open', sector: 'Hinterglemm' });
    expect(find('lift', 'A1')).toMatchObject({ source_name: 'Schattberg X-press I', status: 'open', sector: 'Saalbach' });
    expect(find('lift', 'L3')).toMatchObject({ source_name: 'Steinberg cable car I', status: 'closed', sector: 'Leogang' });
    expect(find('lift', 'E3')).toMatchObject({ source_name: 'Hochhörndl 4er', status: 'closed', sector: 'Fieberbrunn' });
    const zx = lifts.find((i) => i.source_name === 'zellamseeXpress Sektion I');
    expect(zx).toMatchObject({ status: 'closed', sector: 'Viehhofen' });
    expect(zx).not.toHaveProperty('source_id');
  });

  it('keeps run numbers as ids', () => {
    expect(find('run', '30')).toMatchObject({ source_name: '30', status: 'open', sector: 'Hinterglemm' });
    expect(find('run', '216')).toMatchObject({ status: 'closed', sector: 'Leogang' });
    expect(find('run', '110')).toMatchObject({ status: 'open', sector: 'Fieberbrunn' });
    expect(find('run', '1')).toMatchObject({ source_name: '01', status: 'closed', sector: 'Saalbach' });
    expect(runs.find((i) => i.source_name === 'Nebenabfahrt zur Seekar Talstation')).toMatchObject({ status: 'unknown', raw_status: 'unknown' });
  });

  it('throws on unrecognisable input', () => {
    expect(() => adapter.parse({ intermaps: '<html>oops</html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both > 0/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});

describe('saalbach hours', () => {
  const hc = loadResortConfig('saalbach');
  const hraw = loadFixtures('saalbach');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads lift hours with the last ascent from the popup or the description', () => {
    expect(hours('12er KOGEL I')).toEqual({ opens: '08:30', closes: '16:15' });
    expect(hours('Asitz cable car I')).toEqual({ opens: '08:00', closes: '16:15', last_ascent: '16:15' });
    expect(withHours('lift')).toBe(24);
  });
});
