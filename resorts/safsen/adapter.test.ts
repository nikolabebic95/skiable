import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('safsen'), loadResortConfig('safsen'));
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && (i.source_id ?? i.source_name) === id);

describe('safsen adapter', () => {
  it('reads runs and lifts, takes greyed-out ones as closed and leaves out the cross-country tracks', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('lift', 'open'), count('lift', 'closed')]).toEqual([7, 12, 4, 3]);
    expect(find('run', 'Rödingen')?.status).toBe('closed');
    expect(find('lift', 'C')).toMatchObject({ source_name: 'Solbergsliften', status: 'open' });
    expect(find('lift', 'G')).toMatchObject({ source_name: 'Barnens skidland', status: 'open' });
  });
});
