import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('arabba');
const all = adapter.parse(loadFixtures('arabba'), config);

describe('arabba adapter', () => {
  it("parses Arabba's and the Marmolada's lifts from the all-valleys lift page", () => {
    const items = all.filter((i) => i.kind === 'lift');
    expect(items).toHaveLength(22);
    expect(items.filter((i) => i.sector === 'Arabba').map((i) => i.status).filter((s) => s === 'open')).toHaveLength(14);
    expect(items.filter((i) => i.sector === 'Marmolada').every((i) => i.status === 'closed')).toBe(true);
    expect(items[0]).toMatchObject({ source_name: 'Porta Vescovo', status: 'open', raw_status: 'no. 1; icon-check text-success' });
  });

  it('takes only the slopes from Open Data Hub, without numbers that would match other valleys\' pistes', () => {
    const runs = all.filter((i) => i.kind === 'run');
    expect(runs).toHaveLength(38);
    expect(runs.filter((i) => i.status === 'open')).toHaveLength(31);
    expect(runs.find((i) => i.source_name === 'Burz')).toMatchObject({ status: 'closed', sector: 'Arabba' });
    expect(runs.filter((i) => i.source_id).map((i) => i.source_id)).toEqual(['26 Rientro (Arabba)', '38 Rientro (Arabba)']);
  });

  it('throws when the page or a sector is missing', () => {
    expect(() => adapter.parse({}, config)).toThrow(/arabba: missing "lifts"/);
    expect(() => adapter.parse({ lifts: '<div class="row row-caption">Arabba</div>' }, config)).toThrow(/"Marmolada" not found/);
  });
});

describe('arabba hours', () => {
  const hc = loadResortConfig('arabba');
  const hraw = loadFixtures('arabba');
  const hitems = adapter.parse(hraw, hc);
  const hours = (name: string) => hitems.find((i) => i.source_name === name)?.hours;
  const withHours = (kind: string) => hitems.filter((i) => i.kind === kind && i.hours).length;

  it('reads lift hours from the openingtimes data', () => {
    expect(hours('Porta Vescovo')).toEqual({ opens: '08:30', closes: '16:00' });
    expect(withHours('lift')).toBe(22);
  });
});
