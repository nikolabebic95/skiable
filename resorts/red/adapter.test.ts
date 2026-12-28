import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('red');
const items = adapter.parse(raw);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, name: string, list = items) => list.find((i) => i.kind === kind && i.source_name === name);

describe('red adapter', () => {
  it('counts each run once, though it is listed under every lift that serves it', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([104, 3, 0]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift', 'unknown')]).toEqual([8, 1, 0]);
    expect(find('run', 'Terrain Park')?.status).toBe('open');
    expect(find('lift', 'Paradise Chair (triple)')?.hours).toEqual({ opens: '10:00', closes: '15:30' });
  });

  it("keeps a lift's name when its opening date is no longer in it", () => {
    expect(raw.official).toContain('"Kirkup Cat (opens Jan 15)"');
    expect(find('lift', 'Kirkup Cat')?.status).toBe('closed');
  });

  it('reads a lift on hold as closed and leaves states it does not know open to doubt', () => {
    const withState = (s: string) => adapter.parse({ official: raw.official.replace('"name":"T-Bar","status":"OPEN"', `"name":"T-Bar","status":"${s}"`) });
    expect(find('lift', 'T-Bar', withState('WIND HOLD'))).toMatchObject({ status: 'closed', basis: 'on hold' });
    expect(find('lift', 'T-Bar', withState('LIMITED'))?.status).toBe('unknown');
  });
});
