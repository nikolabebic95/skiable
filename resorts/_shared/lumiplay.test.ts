import { describe, expect, it } from 'vitest';
import { lumiplayAdapter } from './lumiplay.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test', timezone: 'Europe/Paris' } as ResortConfig;

interface Item {
  name: string;
  station?: string;
  type?: string;
  trailType?: string;
  level?: string;
  liftType?: string;
  state?: string;
  message?: string;
  usual?: [string, string][];
  today?: [string, string][];
}
const periods = (list?: [string, string][]) => list?.map(([beginTime, endTime]) => ({ beginTime, endTime }));

/** Both files for a lift, a run and the given items; without `state` an item is missing from the states. */
function responses(extra: Item[]) {
  const all: Item[] = [{ name: 'TC Jas', type: 'LIFT', state: 'OPEN' }, { name: 'Jas', state: 'CLOSED' }, ...extra];
  const stations = [...new Set(all.map((i) => i.station ?? 'Bas'))];
  return {
    lumiplay: JSON.stringify({
      items: all.flatMap((i, id) => (i.state === undefined ? [] : [{ id, openingStatus: i.state, message: i.message && { content: i.message }, openingTimesReal: periods(i.today) }])),
    }, null, 2).replaceAll('\n', '\r\n'),
    lumiplay_names: JSON.stringify({
      items: all.map((i, id) => ({
        data: { id, name: i.name, type: i.type ?? 'TRAIL', trailType: i.trailType ?? 'DOWNHILL_SKIING', trailLevel: i.liftType ? undefined : i.level ?? 'BLUE', liftType: i.liftType, openingTimesTheoretic: periods(i.usual) },
      })),
      resorts: stations.map((name) => ({ name, sectors: [{ itemIds: all.flatMap((i, id) => ((i.station ?? 'Bas') === name ? [String(id)] : [])) }] })),
    }, null, 2).replaceAll('\n', '\r\n'),
  };
}
const parse = (...extra: Item[]) => lumiplayAdapter().parse(responses(extra), config).slice(2);

describe('Lumiplay adapter', () => {
  it.each([
    ['OPEN', 'open', undefined],
    ['OPEN_PARTIAL', 'open', 'partly open'],
    ['OPEN_PEDESTRIAN_ONLY', 'closed', 'open to pedestrians only'],
    ['FORECAST', 'closed', 'planned to open'],
    ['FORECAST_NIGHT_SKI', 'closed', 'planned to open'],
    ['DELAYED_SECURING', 'closed', 'opening delayed'],
    ['STOPPED_WIND', 'closed', 'stopped'],
    ['CLOSED', 'closed', undefined],
    ['CLOSED_CONTEST', 'closed', 'closed for a race'],
    ['OUT_OF_PERIOD_SEASON_ENDING', 'closed', 'out of season'],
    ['OPEN_DOWNHILL_ONLY', 'unknown', undefined],
    ['NONE', 'unknown', undefined],
    ['SOMETHING_NEW', 'unknown', undefined],
    [undefined, 'unknown', undefined],
  ])('reads %s as %s', (state, status, basis) => {
    const [item] = parse({ name: 'Mur', state });
    expect(item).toMatchObject({ kind: 'run', source_name: 'Mur', sector: 'Bas', status });
    expect(item.basis).toBe(basis);
  });

  it.each(['PISTE PARTIELLEMENT OUVERTE', 'Partially open', 'SLOPE PARTICIALLY OPEN', 'EN PARTIE HAUTE UNIQUEMENT'])('reads an open run noted "%s" as partly open', (message) => {
    const [open, planned] = parse({ name: 'Mur', state: 'OPEN', message }, { name: 'Bois', state: 'FORECAST', message });
    expect(open).toMatchObject({ status: 'open', basis: 'partly open' });
    expect(planned).toMatchObject({ status: 'closed', basis: 'planned to open' });
  });

  it('takes mogul pistes, and leaves out what is neither a lift nor a piste', () => {
    const items = parse(
      { name: 'Bosses', trailType: 'BUMP_TRAIL', state: 'OPEN' },
      { name: 'Boucle', trailType: 'CROSS_COUNTRY_SKIING', state: 'OPEN' },
      { name: 'Bas > Haut', type: 'LINK', state: 'OPEN' },
    );
    expect(items.map((i) => i.source_name)).toEqual(['Bosses']);
  });

  it("uses today's hours over the usual ones, and none for an item that opens twice", () => {
    const usual: [string, string][] = [['09:00', '16:30']];
    const items = parse(
      { name: 'A', state: 'OPEN', usual },
      { name: 'B', state: 'OPEN', usual, today: [['10:00', '15:00']] },
      { name: 'C', state: 'OPEN', usual: [...usual, ['18:00', '20:00']] },
    );
    expect(items.map((i) => i.hours)).toEqual([{ opens: '09:00', closes: '16:30' }, { opens: '10:00', closes: '15:00' }, undefined]);
  });

  it('tells runs with the same name apart by station, and within a station by colour', () => {
    const items = parse(
      { name: 'Retour', state: 'OPEN' },
      { name: 'RETOUR', station: 'Haut', state: 'CLOSED' },
      { name: 'Ban. Rouge', state: 'OPEN', level: 'RED' },
      { name: 'Ban Rouge', state: 'CLOSED', level: 'BLACK' },
    );
    expect(items.map((i) => i.source_name).sort()).toEqual(['Ban Rouge (Bas, black)', 'Ban. Rouge (Bas, red)', 'RETOUR (Haut)', 'Retour (Bas)']);
  });

  it('tells lifts with the same name in one station apart by their kind', () => {
    const items = parse(
      { name: 'Serra', type: 'LIFT', liftType: 'CHAIRLIFT', state: 'OPEN' },
      { name: 'Serra', type: 'LIFT', liftType: 'SURFACE_LIFT', state: 'CLOSED' },
    );
    expect(items.map((i) => i.source_name)).toEqual(['Serra (Bas, chairlift)', 'Serra (Bas, surface lift)']);
  });

  it('refuses responses without states it knows, or without one of the files', () => {
    const { lumiplay, lumiplay_names } = responses([]);
    expect(() => lumiplayAdapter().parse({ lumiplay: lumiplay.replace('CLOSED', 'X'), lumiplay_names }, config)).toThrow(/no runs/);
    expect(() => lumiplayAdapter().parse({ lumiplay }, config)).toThrow(/missing "lumiplay_names"/);
  });
});
