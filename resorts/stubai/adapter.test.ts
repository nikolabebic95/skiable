import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('stubai');
const items = adapter.parse(loadFixtures('stubai'), config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');
const run = (id: string) => runs.find((r) => r.source_id === id);
const lift = (name: string) => lifts.find((l) => l.source_name === name);

describe('stubai adapter', () => {
  it('parses the glacier lifts, pistes and ski routes, excluding other routes', () => {
    expect(lifts).toHaveLength(25);
    expect(runs).toHaveLength(36);
    expect(runs.every((r) => r.source_id)).toBe(true);
    expect(new Set(runs.map((r) => r.source_id)).size).toBe(36);
    expect(items.find((i) => /Winterwanderweg|Langlaufloipe|Rennstrecke|Geschwindigkeitsmessstrecke/.test(i.source_name))).toBeUndefined();
  });

  it('reports a partially open resort (early December)', () => {
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(16);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(18);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps known items', () => {
    expect(lift('3S Eisgratbahn I')).toMatchObject({ status: 'open', raw_status: 'open' });
    expect(lift('Pfaffengrat')).toMatchObject({ status: 'closed' });
    expect(lift('Daunjoch')?.status).toBe('closed');
    expect(lift('Zauberteppich Eisgrat')?.source_id).toBeUndefined();
    expect(run('5')).toMatchObject({ source_name: '5 Eisjoch', status: 'open' });
    expect(run('28')).toMatchObject({ source_name: '28 Skiweg Mutterberg', status: 'open' });
    expect(run('27')).toMatchObject({ source_name: '27 Daunhill', status: 'closed' });
    expect(run('35')).toMatchObject({ source_name: '35 Wilde Grube', status: 'closed' });
  });

  it('maps intermaps status codes', () => {
    const feed = (status: string) => JSON.stringify({ lifts: [{ status, popup: { title: 'L' } }], slopes: [{ status: 'open', popup: { title: '1 R' } }] });
    const statusOf = (s: string) => adapter.parse({ intermaps: feed(s) }, config).find((i) => i.kind === 'lift')?.status;
    expect(statusOf('OPEN')).toBe('open');
    expect(statusOf('in_preparation')).toBe('closed');
    expect(statusOf('out_of_order')).toBe('closed');
    expect(statusOf('unknown')).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ intermaps: '<html>nope</html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({ intermaps: '{"foo":1}' }, config)).toThrow(/lifts/);
    expect(() => adapter.parse({ intermaps: '{"lifts":[],"slopes":[]}' }, config)).toThrow(/expected both/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
