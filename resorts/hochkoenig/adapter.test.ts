import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('hochkoenig');
const raw = loadFixtures('hochkoenig');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

const list = (tag: string, entries: object[]) =>
  `<h2>Dienten</h2><${tag}><template is="component-data"><script type="application/json">${JSON.stringify({ items: entries })}</script></template></${tag}>`;

describe('hochkoenig adapter', () => {
  it('reads the lifts and runs of every area, without the uphill tracks', () => {
    expect(lifts).toHaveLength(35);
    expect(runs).toHaveLength(52);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(25);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(38);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
    expect(items.some((i) => i.source_name.includes('Aufstiegsspur'))).toBe(false);
  });

  it('maps states, and gives hours to open lifts only', () => {
    expect(lifts.find((l) => l.source_name === 'Sonnbergbahn')).toMatchObject({
      status: 'open',
      sector: 'Maria Alm',
      hours: { opens: '08:30', closes: '16:00' },
    });
    const closed = lifts.find((l) => l.source_name === 'Abergbahn');
    expect(closed?.status).toBe('closed');
    expect(closed?.hours).toBeUndefined();
    expect(runs.find((r) => r.source_id === '10')).toMatchObject({ source_name: 'Familienabfahrt Aberg', status: 'open' });
    expect(runs.find((r) => r.source_id === '10a')?.status).toBe('closed');
  });

  it('leaves a number used by several runs in the name', () => {
    expect(runs.filter((r) => /^1 /.test(r.source_name)).map((r) => r.source_name)).toContain('1 Ostabfahrt');
    const ids = runs.map((r) => r.source_id).filter(Boolean);
    expect(ids).not.toContain('1');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('calls a state it does not know unknown', () => {
    const page = list('mski-core-liftstate', [{ title: 'A', state: '3' }]) + list('mski-core-piststate', [{ title: '7 B' }]);
    expect(adapter.parse({ status: page }, config).map((i) => i.status)).toEqual(['unknown', 'unknown']);
  });

  it('takes the oldest update time', () => {
    const at = (time: string) => `<p>Zuletzt aktualisiert am ${time}</p>`;
    expect(adapter.sourceChangedAt!({ status: at('02.01.2027 08:00:00') + at('31.12.2026 09:30:00') }, config)).toBe('2026-12-31T09:30:00');
    expect(adapter.sourceChangedAt!(raw, config)).toMatch(/^2026-12-25T/);
  });

  it('throws when the lists are gone', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing "status"/);
    expect(() => adapter.parse({ status: '<html></html>' }, config)).toThrow(/page changed/);
    expect(() => adapter.parse({ status: '<mski-core-liftstate></mski-core-liftstate>' }, config)).toThrow(/no items/);
  });
});
