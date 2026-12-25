import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kolasin');
const items = adapter.parse(loadFixtures('kolasin'), config);

/** A minimal page with the RSC payload the real one carries. */
function page(lifts: unknown, banner = ''): string {
  const chunk = `3f:${JSON.stringify(['$', '$L4e', null, { lifts }])}\n`;
  return `<html><body>${banner}<script>self.__next_f.push([1,${JSON.stringify(chunk)}])</script></body></html>`;
}

describe('kolasin adapter', () => {
  const k1600 = items.filter((i) => i.sector !== 'Kolašin 1450');
  const k1450 = items.filter((i) => i.sector === 'Kolašin 1450');

  it('parses all lifts and de-duplicated runs (closed before the season, last report 1 Dec)', () => {
    const lifts = k1600.filter((i) => i.kind === 'lift');
    const runs = k1600.filter((i) => i.kind === 'run');
    expect(lifts.map((l) => l.source_id ?? l.source_name)).toEqual(['K8', 'K7', 'L1', 'L2', 'Pokretna traka']);
    expect(runs.map((r) => r.source_id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '17', '9', '10', '11', '12', '13', '14', '15', '16', 'T']);
    expect(items.every((i) => i.status === 'closed')).toBe(true);
    expect(runs.find((r) => r.source_id === '1')?.source_name).toBe('Jagančar');
    expect(lifts[0]).toMatchObject({ source_name: 'K8 Troglava', source_id: 'K8' });
    expect(items[0].basis).toBe('no report for today yet; last official report 1. decembar 2026. u 19:17');
  });

  it('adds Kolašin 1450 lifts from its feed, and its runs closed while all its lifts are closed', () => {
    expect(k1450.filter((i) => i.kind === 'lift').map((l) => l.source_name)).toEqual(['Vilina voda', 'Ćupovi', 'Carev Do', 'Jezerine', 'Ključ', 'Baby lift']);
    expect(k1450.filter((i) => i.kind === 'run').map((r) => r.source_id)).toEqual(['1450-1', '1450-2', '1450-3', '1450-3a', '1450-3b', '1450-4', '1450-5', '1450-5c', '1450-other']);
    expect(k1450.find((i) => i.source_id === '1450-1')?.basis).toMatch(/all Kolašin 1450 lifts are closed/);
  });

  it('makes Kolašin 1450 runs unknown once a lift runs, and skips an unreadable 1450 feed', () => {
    const skiinfo = loadFixtures('kolasin').skiinfo;
    const open = adapter.parse({ skiinfo, lifts1450: '[{"vilina_voda":"1","cupovi":"0"}]' }, config).filter((i) => i.sector === 'Kolašin 1450');
    expect(open.find((i) => i.source_name === 'Vilina voda')?.status).toBe('open');
    expect(open.find((i) => i.source_name === 'Jezerine')?.status).toBe('unknown');
    expect(open.filter((i) => i.kind === 'run').every((r) => r.status === 'unknown')).toBe(true);
    for (const bad of [undefined, '<html>error</html>', '[]', '[{"foo":"1"}]']) {
      expect(adapter.parse({ skiinfo, ...(bad === undefined ? {} : { lifts1450: bad }) }, config).some((i) => i.sector === 'Kolašin 1450')).toBe(false);
    }
  });

  it('maps open flags, opens a run open under any lift, and omits the basis for a current report', () => {
    const parsed = adapter.parse(
      {
        skiinfo: page([
          { id: 'K8', name: 'K8 Troglava', open: true, trails: [{ id: '1', name: 'Jagančar', open: false }, { id: '2', name: 'Vranjak', open: true }] },
          { id: 'L1', name: 'L1 Sidro', open: false, trails: [{ id: '1', name: 'Jagančar', open: true }] },
          { id: 'PT', name: 'Pokretna traka', trails: [] },
        ]),
      },
      config,
    );
    expect(parsed).toEqual([
      { kind: 'lift', source_name: 'K8 Troglava', source_id: 'K8', status: 'open', raw_status: 'true' },
      { kind: 'lift', source_name: 'L1 Sidro', source_id: 'L1', status: 'closed', raw_status: 'false' },
      { kind: 'lift', source_name: 'Pokretna traka', status: 'unknown', raw_status: 'undefined' },
      { kind: 'run', source_name: 'Jagančar', source_id: '1', status: 'open', raw_status: 'true' },
      { kind: 'run', source_name: 'Vranjak', source_id: '2', status: 'open', raw_status: 'true' },
    ]);
  });

  it("reads when the report is from, today's or an older one", () => {
    expect(adapter.sourceChangedAt!(loadFixtures('kolasin'), config)).toBe('2026-12-01T19:17');
    const footer = (updated: string) => ({ skiinfo: `<input type="date" max="2026-12-25"/><span>Posljednje ažuriranje<!-- -->: <!-- -->${updated}</span>` });
    expect(adapter.sourceChangedAt!(footer('danas, 08:19'), config)).toBe('2026-12-25T08:19');
    expect(adapter.sourceChangedAt!(footer('nema podataka za ovaj dan'), config)).toBeUndefined();
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ skiinfo: '<html><body>nope</body></html>' }, config)).toThrow(/kolasin/);
    expect(() => adapter.parse({ skiinfo: page([]) }, config)).toThrow(/kolasin/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});

describe('kolasin hours', () => {
  const hc = loadResortConfig('kolasin');
  const hraw = loadFixtures('kolasin');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads the status tile\'s hours, not the office\'s', () => {
    expect(adapter.hours!(hraw, hc)).toEqual([{ opens: '09:00', closes: '16:00' }]);
  });
});
