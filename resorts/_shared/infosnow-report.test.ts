import { describe, expect, it } from 'vitest';
import { infosnowReportAdapter } from './infosnow-report.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const adapter = infosnowReportAdapter();
const config = loadResortConfig('schwarzsee');
const page = loadFixtures('schwarzsee').infosnow;
const parse = (infosnow: string) => adapter.parse({ infosnow }, config);
const riggisalp = (infosnow: string) => parse(infosnow).find((i) => i.source_id === 'C');

describe('infosnowReportAdapter', () => {
  it("reads the source's station only, though the page has its neighbours too", () => {
    expect(page).toContain('isCBox310_1');
    expect(parse(page).filter((i) => i.kind === 'lift')).toHaveLength(6);
    const neighbour = { ...config, status_sources: [{ ...config.status_sources[0], url: 'https://www.infosnow.ch/~apgmontagne/?type=ajax&xid=310' }] };
    expect(adapter.parse({ infosnow: page }, neighbour)).not.toEqual(parse(page));
  });

  it('takes the state from the icon, and calls one it does not know unknown', () => {
    const states = [0, 1, 2, 3, 9].map((n) => riggisalp(page.replaceAll('/state/3/1.svg', `/state/3/${n}.svg`))?.status);
    expect(states).toEqual(['unknown', 'open', 'closed', 'closed', 'unknown']);
  });

  it('leaves out what is not a lift, such as tubing', () => {
    expect(riggisalp(page)?.source_name).toBe('Skilift Riggisalpboden');
    expect(riggisalp(page.replace(/2\.svg(" \/><div class="isTxt">C )/, '62.svg$1'))).toBeUndefined();
  });

  it('gives hours that hold for the whole week only, each with its own season', () => {
    const hours = (infosnow: string) => adapter.hours({ infosnow }, config);
    expect(hours(page)).toEqual([{ opens: '08:30', closes: '16:30', from: '2026-12-19', to: '2027-03-14' }]);
    expect(hours(page.replace('Mo - So', 'Sa - So'))).toEqual([]);
    expect(hours(page.replace('<div>19.12.2026', '<div>01.12.2026 - 18.12.2026:</div><div>19.12.2026'))).toEqual(hours(page));
  });

  it('reads the same from a file with Windows line endings', () => {
    expect(parse(page.replace(/\r?\n/g, '\r\n'))).toEqual(parse(page.replace(/\r\n/g, '\n')));
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => parse('<html></html>')).toThrow(/no lifts/);
    expect(() => parse(page.replace('isCBox228_2', 'isCBox1_2'))).toThrow(/no runs/);
  });
});
