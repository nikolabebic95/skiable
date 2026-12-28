import { describe, expect, it } from 'vitest';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { RawResponses } from '../../scripts/lib/types.ts';
import adapter from './adapter.ts';

const config = loadResortConfig('hemavan');
const raw = loadFixtures('hemavan');
const today = '2026-12-28';
const parse = (r: RawResponses = raw, day = today) => adapter.parse(r, config, undefined, day);
const items = parse();
const lift = (id: string, from = items) => from.find((i) => i.kind === 'lift' && i.source_id === id);
const run = (id: string) => items.find((i) => i.kind === 'run' && i.source_id === id);

function changed(edit: (feed: any) => void): RawResponses {
  const feed = JSON.parse(raw.hemavan);
  edit(feed);
  return { hemavan: JSON.stringify(feed) };
}

describe('hemavan adapter', () => {
  it('agrees with the counts the feed gives itself', () => {
    const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift', 'unknown')]).toEqual([8, 2, 0]);
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([18, 24, 0]);
  });

  it("reads names, areas and today's hours", () => {
    expect(lift('I')).toMatchObject({ source_name: 'Centrumliften', status: 'open', sector: 'Centrumområdet', hours: { opens: '10:00', closes: '19:00' } });
    expect(lift('A')).toMatchObject({ source_name: 'Syterliften', status: 'closed', sector: 'Syterbyn' });
    expect(lift('F')).toMatchObject({ source_name: 'Kungsliften', status: 'closed' });
    expect(run('5')).toMatchObject({ source_name: 'Bäcken' });
    expect(items.find((i) => i.source_name === 'Hemavan Snowpark')?.source_id).toBeUndefined();
  });

  it("doesn't call a lift open on a day its timetable is closed", () => {
    const closedToday = changed((f) => {
      const periods = f.lifts.find((l: { code: string }) => l.code === 'I').place.businessPeriods.flatMap((b: { openingPeriods: object[] }) => b.openingPeriods);
      for (const p of periods) p.exceptions = [{ date: today, status: 'closed', opens: null, closes: null }];
    });
    expect(lift('I', parse(closedToday))).toMatchObject({ status: 'closed', raw_status: 'open', basis: 'closed today by its timetable' });
    expect(lift('I', parse(closedToday))?.hours).toBeUndefined();
  });

  it('has nothing open when the whole resort is closed', () => {
    expect(parse(changed((f) => (f.skiAreaHours.state = 'closed'))).filter((i) => i.status === 'open')).toEqual([]);
  });

  it('fails loudly when the feed has no lifts or slopes with a state', () => {
    expect(() => parse({})).toThrow(/missing/);
    expect(() => parse(changed((f) => (f.lifts = [])))).toThrow(/no lifts/);
    expect(() => parse(changed((f) => (f.slopes = [])))).toThrow(/no slopes/);
  });
});
