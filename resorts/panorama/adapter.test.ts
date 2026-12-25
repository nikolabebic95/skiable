import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('panorama');
const raw = loadFixtures('panorama');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('panorama adapter', () => {
  it('reads every lift and trail, with its zone', () => {
    // The page's own 90/138 leaves out the three parks and counts a run in two halves once when both are in the same state
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([94, 51, 145]);
    expect([count('lift', 'open'), count('lift')]).toEqual([10, 11]);
    expect(find('Delesalle')).toMatchObject({ status: 'closed' });
    expect(find('Showoff Blue')).toMatchObject({ status: 'open', sector: 'Mile One' });
  });

  it('says when only part of an open run is open', () => {
    expect(find('Loose Moose')).toMatchObject({ status: 'open', basis: 'Open below Campbells' });
    expect(find('Rollercoaster')).toMatchObject({ status: 'open', basis: 'Mid section closed - divert to Skyline' });
    expect(find('Downhill')!.basis).toBeUndefined();
  });

  it("takes the skiing's hours, not the village gondola's, and none that depend on the weekday", () => {
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '10:00', closes: '17:00' }]);
    expect(find('Village Gondola')!.hours).toEqual({ opens: '08:30', closes: '22:00' });
    expect(find('Silver Platter')!.hours).toBeUndefined();
  });

  it("reads the report's own update time", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-25T07:18:00');
  });

  it('reads the temporary closures as closed, and guesses at nothing else', () => {
    const row = (state: string) =>
      adapter.parse(
        {
          official: `<table id="lifts-info"><tbody><tr><td>Toby Chair</td><td>${state}</td><td></td></tr></tbody></table>
            <table id="trails-info"><tbody><tr><td>Downhill</td><td></td><td>Open</td><td></td><td></td></tr></tbody></table>`,
        },
        config,
      )[0];
    expect(row('On-hold')).toMatchObject({ status: 'closed', basis: 'on hold' });
    expect(row('Delayed')).toMatchObject({ status: 'closed', basis: 'opening delayed' });
    expect(row('Race in Progress')).toMatchObject({ status: 'closed', basis: 'closed for a race' });
    expect(row('Maybe')).toMatchObject({ status: 'unknown', raw_status: 'Maybe' });
  });

  it('refuses a page without the tables', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('panorama: no runs');
  });
});
