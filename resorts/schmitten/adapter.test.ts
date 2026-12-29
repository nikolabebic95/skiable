import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('schmitten');
const items = adapter.parse(loadFixtures('schmitten'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

const page = (rows: string) => `<ul><li><a data-toggle="tab" href="#a">Facilities</a></li><li><a data-toggle="tab" href="#b">Pistes</a></li></ul>
<div class="tab-pane" id="a"><table><tbody><tr><td class="state-icon-container"><i class="icon icon-status-offen text-success icon--status"></i></td><td>7 Schmittenhöhebahn</td></tr></tbody></table></div>
<div class="tab-pane" id="b"><table><tbody>${rows}</tbody></table></div>`;

describe('schmitten adapter', () => {
  it('parses all lifts and runs, excluding other highlights and ski touring', () => {
    expect(lifts).toHaveLength(27);
    expect(runs).toHaveLength(55);
    expect(lifts.every((l) => l.source_id)).toBe(true);
    expect(items.find((i) => /Ronachkopf|Nightslope|Kidsslope|Winter Hiking|Cross Country/.test(i.source_name))).toBeUndefined();
  });

  it('reads the slopes on the Highlights tab as runs', () => {
    for (const source_name of ['Skimovie-Track', 'Snowpark', 'Funslope XXL', 'Schmidolins Dragon Park']) {
      expect(runs.find((r) => r.source_name === source_name)).toMatchObject({ status: 'closed' });
    }
  });

  it('reports both open and closed items (after lift closing time, early December)', () => {
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(10);
    expect(runs.filter((r) => r.status === 'closed')).toHaveLength(45);
    expect(lifts.filter((l) => l.status === 'closed')).toHaveLength(27);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items', () => {
    expect(lifts.find((l) => l.source_id === '7')).toMatchObject({ source_name: 'Schmittenhöhebahn', status: 'closed' });
    expect(lifts.find((l) => l.source_id === '29')?.source_name).toBe('zellamseeXpress section I');
    expect(runs.find((r) => r.source_id === '9b')).toMatchObject({
      source_name: '9b Skiweg Ketting',
      status: 'open',
      raw_status: 'icon-status-offen text-success; open from 4 December',
    });
    expect(runs.find((r) => r.source_id === '20')).toMatchObject({ source_name: '20 Südabfahrt', status: 'closed' });
    expect(runs.find((r) => r.source_id === 'X6')?.source_name).toBe('X6 Rodeo - Buckelpiste');
    // Run 1 is listed twice (two segments): one open, one closed.
    expect(runs.filter((r) => r.source_id === '1').map((r) => r.status)).toEqual(['open', 'closed']);
  });

  it('maps "in preparation" (blinking open icon) to closed', () => {
    const [run] = adapter
      .parse({ official: page('<tr><td class="state-icon-container"><i class="icon icon-status-offen icon--blink text-orange icon--status"></i></td><td>4 Schüttabfahrt</td></tr>') }, config)
      .filter((i) => i.kind === 'run');
    expect(run).toMatchObject({ source_id: '4', status: 'closed' });
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/schmitten/);
    expect(() => adapter.parse({ official: page('') }, config)).toThrow(/0 runs/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});

describe('schmitten hours', () => {
  const hc = loadResortConfig('schmitten');
  const hraw = loadFixtures('schmitten');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads every lift\'s hours', () => {
    expect(hours('Schmittenhöhebahn')).toEqual({ opens: '08:30', closes: '17:00' });
    expect(withHours('lift')).toBe(27);
  });
});
