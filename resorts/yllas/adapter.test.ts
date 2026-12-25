import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('yllas');
const raw = loadFixtures('yllas');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (id: string, from = items) => from.find((i) => i.source_id === id || i.source_name === id);
/** The fixtures with one more assignment at the end of a file; the last one counts, as in the browser. */
const withLine = (key: string, line: string) => adapter.parse({ ...raw, [key]: `${raw[key]}\n${line}\n` }, config);

describe('yllas adapter', () => {
  it('reads the slopes and lifts of both sides, without bike trails, sledge tracks and skinning routes', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([19, 54, 73]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([14, 10, 24]);
    expect(find('5')).toMatchObject({ source_name: 'Aleksin rinne', status: 'open', sector: 'Ylläsjärvi', hours: { opens: '10:00', closes: '19:00' } });
    expect(['51', '53', '75'].map((id) => find(id))).toEqual([undefined, undefined, undefined]);
  });

  it('lists a slope that both sides have once, and keeps the two lifts called Perhe apart', () => {
    expect(items.filter((i) => i.source_id === '32')).toHaveLength(1);
    expect(items.filter((i) => i.source_name.startsWith('Perhe (')).map((i) => i.source_name)).toEqual(['Perhe (Ylläsjärvi)', 'Perhe (Äkäslompolo)']);
    const row = /ys_(\d+)='32';/.exec(raw.yllasski_scripti)![1];
    expect(find('32', withLine('yllasski_scripti', `ys_${row}_avoinna='Avoinna';`))).toMatchObject({ status: 'unknown', raw_status: 'Suljettu / Avoinna' });
  });

  it("closes what has no opening time today, says why a lift stands still, and doesn't guess at a new state", () => {
    const row = /iy_(\d+)_hi_nimi='Vekkuli'/.exec(raw.isoyllas_scripti)![1];
    const vekkuli = (key: string, field: string, value: string) => find('Vekkuli', withLine(key, `iy_${row}_hi_${field}='${value}';`));
    expect(find('Vekkuli')).toMatchObject({ status: 'open' });
    expect(vekkuli('isoyllas_hi', 'extra1', 'x')).toMatchObject({ status: 'closed', raw_status: 'Avoinna, no opening time today' });
    expect(vekkuli('isoyllas_scripti', 'avoinna', 'Wind')).toMatchObject({ status: 'closed', basis: 'closed because of wind' });
    expect(vekkuli('isoyllas_scripti', 'avoinna', 'Huolto')).toMatchObject({ status: 'unknown', raw_status: 'Huolto' });
  });

  it('gives the time of the side that was updated longest ago, and refuses a file without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-25T08:54');
    expect(() => adapter.parse({ ...raw, yllasski_scripti: '<html></html>' }, config)).toThrow('yllas: no runs');
    expect(() => adapter.parse({ ...raw, isoyllas_hi: '' }, config)).toThrow('missing "isoyllas_hi"');
  });
});
