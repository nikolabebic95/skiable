import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('castle');
const raw = loadFixtures('castle');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('castle adapter', () => {
  it('reads every lift, and the trails of every zone', () => {
    expect([count('lift', 'open'), count('lift', 'closed')]).toEqual([4, 3]);
    expect([count('run', 'open'), count('run', 'closed')]).toEqual([103, 16]); // the page says 103 of 120
    expect(find('Sundance (Blue) Chair')).toEqual({ kind: 'lift', source_name: 'Sundance (Blue) Chair', status: 'closed', raw_status: 'Closed' });
    expect(find('Cinch Traverse')).toMatchObject({ status: 'open', sector: 'Chutes Far Chutes' });
    expect(find('Tamarack')).toMatchObject({ kind: 'run', status: 'open', sector: 'Tamarack Red Chair' });
  });

  it('counts a lift that is on hold as closed, and leaves a state it does not know unknown', () => {
    const withState = (s: string) => adapter.parse({ official: raw.official.replaceAll('alt="Open"', `alt="${s}"`) }, config);
    expect(find('Green Chair', withState('Stopped'))).toMatchObject({ status: 'closed', basis: 'on hold' });
    expect(find('Green Chair', withState('Partial'))).toMatchObject({ status: 'unknown', raw_status: 'Partial' });
  });

  it('refuses a page without the tables', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('castle: parsed 0 lifts');
  });

  it("reads the report's time", () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-25T07:13:00');
  });
});
