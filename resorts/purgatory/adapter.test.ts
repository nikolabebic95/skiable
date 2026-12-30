import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import type { ResortConfig, SourceItem } from '../../scripts/lib/types.ts';

const html = readFileSync(new URL('./fixtures/official.html', import.meta.url), 'utf8');
const config = {} as ResortConfig;
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(html);
const get = (name: string, from = items) => from.find((i) => i.source_name === name);
const parks = items.filter((i) => i.sector === 'Terrain parks');
const count = (kind: SourceItem['kind'], status?: string) => items.filter((i) => i.kind === kind && !parks.includes(i) && (!status || i.status === status)).length;

describe('Purgatory adapter', () => {
  it("agrees with the page's own totals: 92/114 trails and, with the ski school's carpet, 9/12 lifts open", () => {
    expect([count('run', 'open'), count('run')]).toEqual([92, 114]);
    expect([count('lift', 'open'), count('lift')]).toEqual([8, 12]);
    expect(get('Ski School Magic Carpet #10')).toMatchObject({ status: 'closed', basis: 'open for ski school only' });
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('reads the terrain parks', () => {
    expect(parks.map((i) => [i.source_name, i.status])).toEqual([
      ['Horns', 'open'], ['Halo', 'open'], ['Headwaters', 'open'], ['Pitchfork', 'closed'], ['Pitchfork Halfpipe', 'closed'], ['Nastar Race Area', 'closed'],
    ]);
  });

  it('gives lifts their own hours and trails those of their area', () => {
    expect(get('Engineer Double #2')).toEqual({
      kind: 'lift', source_name: 'Engineer Double #2', status: 'closed', basis: 'on hold', raw_status: 'On Hold', hours: { opens: '09:00', closes: '16:00' },
    });
    expect(get('Lower Pandemonium')).toEqual({
      kind: 'run', source_name: 'Lower Pandemonium', status: 'open', raw_status: 'Open', sector: 'Frontside', hours: { opens: '09:00', closes: '16:00' },
    });
    const early = parse(html.replaceAll('9am-4pm', '8:30am - 4pm'));
    expect(get('Lower Pandemonium', early)?.hours).toEqual({ opens: '08:30', closes: '16:00' });
  });

  it('never reads "open as needed" or a state it does not know as open', () => {
    for (const state of ['Open As Needed', 'Something']) {
      const changed = parse(html.replace(/(m-status-open">\s*)Open/g, `$1${state}`));
      expect(get('Lower Pandemonium', changed)?.status).toBe('unknown');
      expect(changed.some((i) => i.status === 'open')).toBe(false);
    }
  });

  it('refuses a missing or empty page', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing "official"/);
    expect(() => parse('<html><body></body></html>')).toThrow(/purgatory: no/);
  });
});
