import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('jahorina');
const raw = loadFixtures('jahorina');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);

describe('jahorina adapter', () => {
  it('parses all lifts and runs, excluding kindergartens, park, ski bike and sledding', () => {
    expect(lifts).toHaveLength(14);
    expect(runs).toHaveLength(25);
    expect(runs.every((r) => r.source_id)).toBe(true);
    for (const name of ['Poligon Ogorjelica', 'Snowboard park', 'Ski bike', 'Sankalište']) {
      expect(items.find((i) => i.source_name === name)).toBeUndefined();
    }
  });

  it('reports the pre-season closed resort (9 Dec 2026)', () => {
    expect(items.every((i) => i.status === 'closed')).toBe(true);
    expect(lifts.find((l) => l.source_name === 'Šestosjed Skočine')).toMatchObject({ raw_status: 'Ne radi' });
    expect(run('1')).toMatchObject({ source_name: 'Poljice', sector: 'Poljice', raw_status: 'Zatvorena' });
  });

  it('splits piste number and name', () => {
    expect(run('1c')?.source_name).toBe('Poljice');
    expect(run('2a')?.source_name).toBe('Ogorjelica 1');
    expect(run('6b')?.source_name).toBe('Skočine');
    expect(run('8')?.source_name).toBe('Novak Đoković'); // "(plava staza)" label dropped
    expect(run('9b')?.source_name).toBe('Trnovo');
  });

  it('maps the oc-dsi-on class to open', () => {
    const html = raw.skiinfo
      .replace(/oc-dsi-item oc-dsi-off(">\s*<span[^>]*>(?:(?!<\/li>)[\s\S])*?Gondola Poljice)/, 'oc-dsi-item oc-dsi-on$1')
      .replace(/oc-dsi-item oc-dsi-off(">(?:(?!<\/li>)[\s\S])*?Staza 5 –)/, 'oc-dsi-item oc-dsi-on$1');
    const parsed = adapter.parse({ skiinfo: html }, config);
    expect(parsed.filter((i) => i.status === 'open').map((i) => i.source_id ?? i.source_name)).toEqual(['Gondola Poljice', '5']);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ skiinfo: '<html><body>nope</body></html>' }, config)).toThrow(/jahorina/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});

describe('jahorina hours', () => {
  const hc = loadResortConfig('jahorina');
  const hraw = loadFixtures('jahorina');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('gives lifts the lift card\'s hours and runs the runs card\'s', () => {
    expect(adapter.hours!(hraw, hc)).toEqual([{ opens: '09:00', closes: '16:00' }]);
    expect(hitems.every((i) => i.hours?.opens === '09:00' && i.hours.closes === '16:00')).toBe(true);
  });
});
