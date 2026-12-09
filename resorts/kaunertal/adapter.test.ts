import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kaunertal');
const items = adapter.parse(loadFixtures('kaunertal'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('kaunertal adapter', () => {
  it('reads lifts and ski runs, and skips toboggan, fun slope, snow park and tubing', () => {
    expect(lifts).toHaveLength(10);
    expect(runs).toHaveLength(23);
    expect(items.find((i) => /Rodelbahn|Funslope|Snowpark|Tubing/.test(i.source_name))).toBeUndefined();
    expect(items.every((i) => i.sector === 'Kaunertal Glacier')).toBe(true);
  });

  it('maps the status dots and keeps piste numbers as ids', () => {
    expect(lifts.find((l) => l.source_name === 'Karlesjochbahn')).toMatchObject({ status: 'open' });
    expect(lifts.find((l) => l.source_name === 'Nörderjoch')).toMatchObject({ status: 'closed' });
    expect(lifts.every((l) => l.source_id === undefined)).toBe(true);
    expect(runs.find((r) => r.source_id === '1')).toMatchObject({ source_name: 'Murml', status: 'open' });
    expect(runs.find((r) => r.source_id === '11')).toMatchObject({ source_name: 'Black Ibex', status: 'closed' });
    expect(runs.find((r) => r.source_id === 'z')).toMatchObject({ source_name: 'Gletscherstraße: Ochsenalm - Gletscherparkplatz' });
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(8);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(14);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps an unrecognised dot class to unknown', () => {
    const html = (dot: string) =>
      '<div class="statusWrapper"><div class="tableTopBar"><h3>Kaunertal Glacier</h3></div><table class="ktgTable"><thead><tr><th>Liftname</th></tr></thead>' +
      `<tbody><tr><td>Lift A</td><td class="status"><div class="tableDot ${dot}"></div></td></tr></tbody></table></div>` +
      '<div class="statusWrapper"><table class="ktgTable"><thead><tr><th>Slopenumber</th></tr></thead>' +
      '<tbody><tr><td>1</td><td>Run A</td><td class="status"><div class="tableDot"></div></td></tr></tbody></table></div>';
    expect(adapter.parse({ nowbox: html('preparation') }, config)[0]).toMatchObject({ status: 'unknown' });
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ nowbox: '<html><body>maintenance</body></html>' }, config)).toThrow(/no status tables/);
    expect(() => adapter.parse({ nowbox: '<table class="ktgTable"><thead><tr><th>Foo</th></tr></thead></table>' }, config)).toThrow(/unexpected/);
    expect(() =>
      adapter.parse({ nowbox: '<table class="ktgTable"><thead><tr><th>Liftname</th></tr></thead><tbody></tbody></table>' }, config),
    ).toThrow(/expected both/);
  });
});
