import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('muju');
const raw = loadFixtures('muju');
const parse = (official: string, today = '2026-12-29') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

/** The page with these sessions marked for a lift. */
const withSessions = (lift: string, marks: string, name = lift) => {
  const boxes = [...marks].map((m) => (m === '1' ? '<li class="on"></li>' : '<li></li>')).join('');
  return parse(raw.official.replace(new RegExp(`(<p>${lift} ?</p>(?:(?!color_check)[\\s\\S])*<ul class="color_check">)(?:<li[^>]*></li>)+`), `$1${boxes}`))
    .find((i) => i.kind === 'lift' && i.source_name === name);
};

// The page of 2026-12-29, 08:51 in Korea.
describe('muju adapter', () => {
  it('takes what is planned for the daytime as open', () => {
    expect(names('run', 'open')).toEqual(['이스턴하단', 'Spieß Lowest', '스키학교강습장', '이스턴상단', '루키힐', '커넥션']);
    expect(names('run', 'closed')).toHaveLength(19);
    expect(names('lift', 'open')).toEqual(['Ssang Ssang', '에코', 'School Bus', 'Boat', 'Yacht']);
    expect(names('lift', 'closed')).toHaveLength(8);
  });

  it('reads the hours from the sessions, with night skiing as a note', () => {
    expect(withSessions('에코', '01110')?.hours).toEqual({ opens: '09:00', closes: '16:00', note: 'night skiing 18:00–22:00' });
    expect(withSessions('에코', '11000')?.hours).toEqual({ opens: '07:00', closes: '12:00' });
    expect(withSessions('에코', '00010')).toMatchObject({ status: 'closed', raw_status: '야간' });
    expect(withSessions('에코', '00010')?.hours).toBeUndefined();
  });

  it('has the shorter hours of the gondola and Harmony', () => {
    expect(withSessions('곤도라', '01100', 'Gondola')?.hours).toEqual({ opens: '09:30', closes: '15:30' });
  });

  it("doesn't take another day's plan for today's", () => {
    const old = parse(raw.official, '2026-12-30');
    expect(new Set(old.map((i) => i.status))).toEqual(new Set(['unknown']));
    expect(old[0].basis).toBe('the page is about 2026-12-29');
  });

  it('throws on a page it does not recognise', () => {
    expect(() => parse('<html><body>nope</body></html>')).toThrow(/muju/);
    expect(() => parse(raw.official.replaceAll('<li class="on"></li>', ''))).toThrow(/sessions/);
  });
});
