import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('isaberg'), loadResortConfig('isaberg'));
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && (i.source_id ?? i.source_name) === id);

describe('isaberg adapter', () => {
  it('reads runs by number and lifts by name, with partly open ones as open', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('lift', 'open'), count('lift', 'closed')]).toEqual([5, 7, 6, 2]);
    expect(find('run', '9')).toMatchObject({ source_name: 'Transporten', status: 'open', raw_status: 'open: Delvis öppen, mot Dalbacken' });
    expect(find('lift', 'Knapplift - Toppliftarna 1')?.status).toBe('open');
    expect(find('lift', 'Knapplift - Toppliftarna 2')?.status).toBe('closed');
  });

  it('has no state for the twin lifts that disagree', () => {
    expect(find('lift', 'Ankarlift - Dalliftarna 1')?.status).toBe('unknown');
    expect(find('lift', 'Ankarlift - Dalliftarna 2')?.status).toBe('unknown');
  });
});
