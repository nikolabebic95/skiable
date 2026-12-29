import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('krasnayapolyana');
const raw = loadFixtures('krasnayapolyana');
const items = adapter.parse(raw, config);
const find = (id: string, from = items) => from.find((i) => i.source_id === id)!;

describe('krasnayapolyana adapter', () => {
  it('reads every lift and run, with codes in Latin letters', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(15);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(40);
    expect(new Set(items.map((i) => i.source_id)).size).toBe(55);
    expect(items.filter((i) => /[А-Я]/.test(i.source_id! + i.source_name.split(' ')[0].replace('Учебная', '')))).toEqual([]);
    expect(find('K1')).toMatchObject({ source_name: 'K1 Красная Поляна', status: 'closed' });
    expect(find('2B')).toMatchObject({ source_name: '2B Красная Поляна', status: 'closed' });
  });

  it("reads the site's three states and guesses no other", () => {
    const states = ['open', 'paused', 'soon'];
    let n = 0;
    const lifts = raw.lifts.replace(/"operation_state":"closed"/g, (m) => (n < 3 ? `"operation_state":"${states[n++]}"` : m));
    const day = adapter.parse({ ...raw, lifts }, config);
    expect(find('K1', day).status).toBe('open');
    expect(find('K2', day)).toMatchObject({ status: 'closed', basis: 'temporarily closed' });
    expect(find('K3', day).status).toBe('unknown');
  });

  it('reads the hours, and drops ones that end when they start', () => {
    expect(find('K2').hours).toEqual({ opens: '08:20', closes: '18:15', last_ascent: '17:00' });
    expect(find('2B').hours).toEqual({ opens: '08:20', closes: '21:45', note: 'closed 16:30–18:30' });
    expect(find('15A').hours).toEqual({ opens: '08:00', closes: '20:00' });
    expect(find('snowpark1_1_1').hours).toBeUndefined();
    expect(adapter.hours!(raw, config, '2026-12-28')).toEqual([{ opens: '08:00', closes: '18:15' }]);
  });

  it('takes the latest change as the time of the states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T19:45:06.171Z');
  });

  it('refuses data without the list', () => {
    expect(() => adapter.parse({ ...raw, lifts: '0:{"items":[]}' }, config)).toThrow('krasnayapolyana: no lifts');
  });
});
