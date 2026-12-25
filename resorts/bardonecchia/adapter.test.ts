import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('bardonecchia');
const raw = loadFixtures('bardonecchia');
const lifts = adapter.parse(raw, config);

/** The page with one lift's "Open today" (0) or forecast (1) icon replaced. */
function withIcon(lift: string, column: 0 | 1, icon: string) {
  const at = raw.lifts.indexOf(`<td>${lift}</td>`);
  let n = 0;
  return { lifts: raw.lifts.slice(0, at) + raw.lifts.slice(at).replace(/icon-open\.svg/g, (m) => (n++ === column ? icon : m)) };
}
const stateOf = (page: { lifts: string }, name: string) => adapter.parse(page, config).find((l) => l.source_name === name)?.status;

describe('bardonecchia adapter', () => {
  it('reads every lift, all open on 25 Dec 2026', () => {
    expect(lifts).toHaveLength(17);
    expect(lifts.every((l) => l.kind === 'lift' && l.status === 'open')).toBe(true);
    expect(lifts.find((l) => l.source_name === 'Jafferau Baby')?.sector).toBe('Jafferau');
    expect(lifts.find((l) => l.source_name === 'Baby 3')?.sector).toBe('Colomion');
  });

  it('takes the state from "Open today", not from the forecast for a coming day', () => {
    expect(stateOf(withIcon('Baby 3', 0, 'icon-closed.svg'), 'Baby 3')).toBe('closed');
    expect(stateOf(withIcon('Baby 3', 1, 'icon-closed.svg'), 'Baby 3')).toBe('open');
  });

  it('calls an unfamiliar icon unknown', () => {
    expect(stateOf(withIcon('Baby 3', 0, 'icon-wind.svg'), 'Baby 3')).toBe('unknown');
  });

  it('reads a page with Windows line endings the same', () => {
    expect(adapter.parse({ lifts: raw.lifts.replace(/\r?\n/g, '\r\n') }, config)).toEqual(lifts);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
    expect(() => adapter.parse({ lifts: '<html></html>' }, config)).toThrow(/Open today/);
  });
});
