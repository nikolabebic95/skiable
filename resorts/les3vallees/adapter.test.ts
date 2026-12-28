import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('les3vallees');
const raw = loadFixtures('les3vallees');
const items = adapter.parse(raw, config);
const find = (id: string, from = items) => from.find((i) => i.source_id === id);

/** The fixture with some fields of one run changed. */
function withTrack(id: number, change: object) {
  const tracks = (JSON.parse(raw.tracks) as { id: number }[]).map((t) => (t.id === id ? { ...t, ...change } : t));
  return adapter.parse({ ...raw, tracks: JSON.stringify(tracks) }, config);
}

describe('les3vallees adapter', () => {
  it('gives every run and lift its own key', () => {
    expect([items.filter((i) => i.kind === 'run').length, items.filter((i) => i.kind === 'lift').length]).toEqual([393, 162]);
    expect(new Set(items.map((i) => i.source_id)).size).toBe(items.length);
  });

  it('keeps runs with the same name and difficulty in different valleys apart', () => {
    expect(items.filter((i) => i.source_name === 'Coqs').map((i) => [i.source_id, i.status])).toEqual([
      ['track-871', 'open'],
      ['track-872', 'closed'],
    ]);
  });

  it('joins the pieces of one run, and says so when only some are open', () => {
    expect(items.filter((i) => i.source_name === 'Fôret')).toHaveLength(1);
    expect(find('track-938')).toMatchObject({ source_name: 'Fôret', status: 'unknown', basis: 'only partly open' });
  });

  it("doesn't show a partly open or reserved run as open", () => {
    expect(find('track-1015')).toMatchObject({ status: 'unknown', basis: 'only the upper part is open' });
    expect(find('track-1102')).toMatchObject({ status: 'unknown', basis: 'only the lower part is open' });
    expect(find('track-753')).toMatchObject({ status: 'unknown', basis: 'reserved for a competition' });
  });

  it("doesn't show another valley's state on a run the feed mixes up", () => {
    expect(find('track-920')).toMatchObject({ source_name: 'Eterlou', status: 'closed' });
    expect(find('track-921')).toMatchObject({ source_name: 'Eterlou', status: 'unknown' });
    expect(find('track-921')?.hours).toBeUndefined();
  });

  it('reads a planned opening as closed', () => {
    expect(find('track-1266')).toMatchObject({ status: 'closed', basis: 'planned to open' });
    expect(find('track-871', withTrack(871, { opened: true, openedScheduled: true }))).toMatchObject({ status: 'closed', basis: 'planned to open' });
  });

  it('leaves out what is not a ski run or lift', () => {
    const names = items.map((i) => i.source_name).join('\n');
    expect(names).not.toMatch(/portion cach|luge|rando|tyrolienne|PAS DE NOM/i);
    expect(items.filter((i) => i.kind === 'lift' && i.source_name === 'Plan des Mains').map((i) => i.source_id)).toEqual(['lift-394']);
  });

  it('gives hours only when they are a real time span', () => {
    expect(find('lift-301')?.hours).toEqual({ opens: '09:05', closes: '16:35' });
    expect(find('track-871', withTrack(871, { openingHour: '17:00:00', closingHour: '09:00:00' }))?.hours).toBeUndefined();
  });

  it("doesn't let the village lifts that run into the night set the resort's hours", () => {
    expect(find('lift-433')?.hours?.closes).toBe('23:30');
    expect(adapter.hours?.(raw, config)).toEqual([{ opens: '08:30', closes: '17:00' }]);
  });

  it('rejects an answer that is not the feed', () => {
    expect(() => adapter.parse({ ...raw, lifts: '<html></html>' }, config)).toThrow(/lifts isn't JSON/);
    expect(() => adapter.parse({ ...raw, tracks: '[]' }, config)).toThrow(/no items in tracks/);
    expect(() => withTrack(871, { opened: 'yes' })).toThrow(/unexpected item in tracks/);
  });
});
