import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('angelfire');
const raw = loadFixtures('angelfire');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('angelfire adapter', () => {
  it('reads every trail and lift; the page counted 18 of 96 trails and 6 of 8 lifts open', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([18, 78, 96]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift')]).toEqual([6, 2, 8]);
    expect(find("Headin' Home")).toMatchObject({ kind: 'run', status: 'open' });
    expect(find('Heck No')).toMatchObject({ kind: 'run', status: 'open' }); // open, not groomed
    expect(find('Rakes Rider')).toMatchObject({ kind: 'lift', status: 'closed' });
  });

  it("doesn't guess at a state it doesn't know, and refuses a page without the tables", () => {
    const odd = adapter.parse({ official: raw.official.replaceAll('>closed<', '>on hold<') }, config);
    expect(odd.find((i) => i.source_name === 'Rakes Rider')).toMatchObject({ status: 'unknown', raw_status: 'on hold' });
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('angelfire: no runs');
  });

      it('says so when the report is cleared overnight', () => {
        const night = '<h2>Lift Status</h2><p class="lead">Pending update. Updates are made at 5 a.m. MST.</p>';
        expect(() => adapter.parse({ official: night }, config)).toThrow('clears its report overnight');
      });
});
