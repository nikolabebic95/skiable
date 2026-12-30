import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('kiroro');
const raw = loadFixtures('kiroro');
const parse = (official: string, today = '2026-12-28') => adapter.parse({ official }, config, undefined, today);
const items = parse(raw.official);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (id: string, from = items) => from.find((i) => i.source_id === id);
/** The page with another state for the gondola and the first course. */
const withState = (name: string) =>
  raw.official.replace('Kiroro Gondola<span class="status close">Closed', `Kiroro Gondola<span class="status ${name}">${name}`).replace('<span class="status close">', `<span class="status ${name}">`);

describe('kiroro adapter', () => {
  it('reads the lifts, courses and tree-run areas, all closed for the night', () => {
    expect([count('lift', 'closed'), count('lift')]).toEqual([9, 9]);
    expect([count('run', 'closed'), count('run')]).toEqual([28, 28]);
    expect(find('797')).toMatchObject({ kind: 'lift', source_name: 'Center Express', raw_status: 'Closed', hours: { opens: '09:00', closes: '19:00' } });
    expect(find('8')).toMatchObject({ kind: 'run', source_name: 'Asari Course1-A' });
    expect(find('tree-1')).toMatchObject({ source_name: 'Powder Ridge', sector: 'Tree run area' });
  });

  it("knows the page's other states, and doesn't guess at a new one", () => {
    expect(find('8', parse(withState('open')))).toMatchObject({ status: 'open' });
    expect(find('792', parse(withState('active')))).toMatchObject({ status: 'open' });
    expect(find('792', parse(withState('slow')))).toMatchObject({ status: 'open', basis: 'running slowly' });
    expect(find('792', parse(withState('hold')))).toMatchObject({ status: 'closed', basis: 'on hold' });
    expect(find('792', parse(withState('new')))).toMatchObject({ status: 'unknown', raw_status: 'new' });
  });

  it("doesn't take yesterday's running lifts for today's", () => {
    const next = parse(withState('active'), '2026-12-29');
    expect(find('792', next)).toMatchObject({ status: 'unknown', basis: 'not updated since 2026-12-28' });
    expect(find('8', next)).toMatchObject({ status: 'open', basis: 'as of 2026-12-28' });
    expect(find('794', next)).toMatchObject({ status: 'closed' });
  });

  it('gives the time of the last change, and refuses a page without states', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T15:30:00');
    expect(() => parse('<html></html>')).toThrow('kiroro: lifts');
  });
});
