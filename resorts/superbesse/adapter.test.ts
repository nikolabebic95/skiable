import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('superbesse');
// Saved at night: nothing is open, and what opens in the morning is "scheduled".
const raw = loadFixtures('superbesse');
const failures: string[] = [];
const parse = (r = raw) => adapter.parse(r, config, (key) => failures.push(key));
const items = parse();
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('superbesse adapter', () => {
  it('reads the bulletins of both stations', () => {
    const count = (sector: string, kind: string) => items.filter((i) => i.sector === sector && i.kind === kind).length;
    expect([count('Super-Besse', 'run'), count('Super-Besse', 'lift')]).toEqual([33, 19]);
    expect([count('Le Mont-Dore', 'run'), count('Le Mont-Dore', 'lift')]).toEqual([35, 14]);
    expect(find('LES LONGES')?.source_key).toBe('montdore');
  });

  it("doesn't show a planned opening as open", () => {
    expect(find('TPH PERDRIX')).toMatchObject({ status: 'closed', raw_status: 'scheduled', hours: { opens: '09:00', closes: '16:30' } });
    expect(items.filter((i) => i.status === 'open')).toEqual([]);
  });

  it('keeps the two runs called Lys Martagon apart', () => {
    const montdore = raw.montdore.replace(/(LYS MARTAGON<\/span>.*?lp_runway_trail_)\w+/, '$1opened');
    const opened = parse({ ...raw, montdore });
    expect(find('LYS MARTAGON', opened)).toMatchObject({ sector: 'Super-Besse', status: 'closed' });
    expect(find('LYS MARTAGON (Mont-Dore)', opened)).toMatchObject({ sector: 'Le Mont-Dore', status: 'open' });
  });

  it("still gives Super-Besse when Le Mont-Dore's bulletin is missing or broken", () => {
    const { montdore: _, ...only } = raw;
    expect(parse(only)).toHaveLength(52);
    expect(failures).toEqual([]);
    expect(parse({ ...raw, montdore: '<html></html>' })).toHaveLength(52);
    expect(failures).toEqual(['montdore']);
  });
});
