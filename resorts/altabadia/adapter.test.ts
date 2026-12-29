import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { PAGE_SEPARATOR } from '../../scripts/lib/http.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('altabadia');
const raw = loadFixtures('altabadia');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('altabadia adapter', () => {
  it('joins the first page with every "load more" page', () => {
    expect(lifts).toHaveLength(54);
    expect(runs).toHaveLength(101);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(45);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items, decoding entities, with numbers kept out of source_id (they repeat per village)', () => {
    expect(lifts[0]).toMatchObject({ source_name: 'Falzarego - Lagazuoi', status: 'closed' });
    expect(lifts[0].raw_status).toContain('no. 1');
    expect(lifts[1]).toMatchObject({ source_name: 'Col Alto', status: 'open' });
    expect(lifts[1].raw_status).toContain('no. 1');
    expect(runs.find((r) => r.source_name === "Costes da l'Ega")).toMatchObject({ status: 'open' });
  });

  it('gives only slopes that share a name an id, with their number', () => {
    // The page has since renamed the first one "Seggiovia Pralongiá (Punta Trieste - La Marmotta)".
    expect(items.filter((i) => i.source_id).map((i) => i.source_id)).toEqual([
      'Seggiovia Pralongiá (21 B)',
      'Seggiovia Pralongiá (21 A)',
      'Seggiovia Pralongiá (21 B)',
    ]);
  });

  it('throws when a page is missing or paging lost rows', () => {
    expect(() => adapter.parse({ page: raw.page, slopes_more: raw.slopes_more }, config)).toThrow(/missing "lifts_more"/);
    // Trimmed, because a Windows checkout can turn the fixture's line endings into CRLF.
    const short = (s: string) => s.split(PAGE_SEPARATOR.trim()).slice(1).join(PAGE_SEPARATOR);
    expect(() => adapter.parse({ ...raw, lifts_more: short(raw.lifts_more) }, config)).toThrow(/42 lifts but the site's list has 54/);
    expect(() => adapter.parse({ ...raw, slopes_more: short(raw.slopes_more) }, config)).toThrow(/89 slopes but the site's list has 101/);
  });

  it('accepts a summary box total that differs from the list', () => {
    const page = raw.page.replace(/45 \/ 54/, '50 / 53');
    expect(page).not.toBe(raw.page);
    expect(adapter.parse({ ...raw, page }, config).filter((i) => i.kind === 'lift')).toHaveLength(54);
  });

  it('throws when a list count is missing or unreadable', () => {
    expect(() => adapter.parse({ ...raw, lifts_count: '<html>Error</html>' }, config)).toThrow(/"lifts_count"/);
    const { slopes_count: _, ...withoutSlopesCount } = raw;
    expect(() => adapter.parse(withoutSlopesCount, config)).toThrow(/"slopes_count"/);
  });
});

describe('altabadia hours', () => {
  const hc = loadResortConfig('altabadia');
  const hraw = loadFixtures('altabadia');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads every lift\'s hours', () => {
    expect(hours('Falzarego - Lagazuoi')).toEqual({ opens: '09:00', closes: '16:30' });
    expect(withHours('lift')).toBe(54);
  });
});
