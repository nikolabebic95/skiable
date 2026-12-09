import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('pitztal');
const items = adapter.parse(loadFixtures('pitztal'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);
const lift = (name: string) => lifts.find((l) => l.source_name === name);

const page = (liftRows: string, slopeRows: string) => `
  <div id="liftStatus"><table><tbody>${liftRows}</tbody></table></div>
  <div id="pistenStatus"><table><tbody>${slopeRows}</tbody></table></div>`;
const liftRow = (name: string, dot: string) =>
  `<tr><td class="hideOnMobile">GLE || ${name}</td><td class="workingPeriod"></td><td class="status"><div class="tableDot ${dot}"></div></td></tr>`;
const slopeRow = (code: string, name: string, dot: string) =>
  `<tr><td><span>${code}</span></td><td class="workingPeriod">RIFF || ${name}</td><td class="status"><div class="tableDot ${dot}"></div></td></tr>`;

describe('pitztal adapter', () => {
  it('parses lifts and runs of the glacier and Rifflsee, skipping the fun slope', () => {
    expect(lifts).toHaveLength(12);
    expect(runs).toHaveLength(29);
    expect(runs.filter((r) => !r.source_id).map((r) => r.source_name)).toEqual(['Family Cross']);
    expect(items.find((i) => /Ibex Slope/.test(i.source_name))).toBeUndefined();
    expect(new Set(items.map((i) => i.sector))).toEqual(new Set(['Pitztal Glacier', 'Rifflsee']));
  });

  it('reports the glacier open and Rifflsee closed (early December)', () => {
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(6);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(10);
    expect(items.filter((i) => i.sector === 'Rifflsee').every((i) => i.status === 'closed')).toBe(true);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items', () => {
    expect(lift('Gletscherexpress')).toMatchObject({ status: 'open', sector: 'Pitztal Glacier' });
    expect(lift('Schlepplift Brunnenkogel')?.status).toBe('open');
    expect(lift('Rifflseebahn')).toMatchObject({ status: 'closed', sector: 'Rifflsee' });
    expect(lift('Rifflseebahn')?.raw_status).toMatch(/ab 12 DEZ 2026/);
    expect(run('20')).toMatchObject({ source_name: '20 Mittagskogel', status: 'open', sector: 'Pitztal Glacier' });
    expect(run('24')).toMatchObject({ source_name: '24 Pitz-Live', status: 'closed' });
    expect(run('10a')).toMatchObject({ source_name: '10a Plodersee', status: 'closed', sector: 'Rifflsee' });
  });

  it('maps status dots', () => {
    const statusOf = (dot: string) =>
      adapter.parse({ official: page(liftRow('L', dot), slopeRow('1', '1 R', '')) }, config).find((i) => i.kind === 'lift')?.status;
    expect(statusOf('')).toBe('open');
    expect(statusOf('closed')).toBe('closed');
    expect(statusOf('preparation')).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ official: '<html>nope</html>' }, config)).toThrow(/liftStatus/);
    expect(() => adapter.parse({ official: page('', '') }, config)).toThrow(/expected both/);
  });
});

describe('pitztal hours', () => {
  const hc = loadResortConfig('pitztal');
  const hraw = loadFixtures('pitztal');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads each lift\'s hours and the winter seasons of both areas', () => {
    expect(hours('Gletscherexpress')).toEqual({ opens: '08:40', closes: '16:20' });
    expect(hours('Wildspitzbahn')).toEqual({ opens: '09:00', closes: '15:45' });
    expect(withHours('lift')).toBe(11);
    expect(withHours('run')).toBe(0);
    expect(adapter.hours!(hraw, hc)).toEqual([
      { opens: '08:40', closes: '16:20', from: '2026-09-26', to: '2027-05-02', sector: 'Pitztal Glacier' },
      { opens: '08:30', closes: '16:00', from: '2026-12-12', to: '2027-04-04', sector: 'Rifflsee' },
    ]);
  });
});
