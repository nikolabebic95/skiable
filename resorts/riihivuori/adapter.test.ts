import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('riihivuori'), loadResortConfig('riihivuori'));
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, id: string) => items.find((i) => i.kind === kind && (i.source_id ?? i.source_name) === id);

describe('riihivuori adapter', () => {
  it('reads slopes and lifts, takes one with snowmaking as closed and leaves out the sledging hill', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('lift', 'open'), count('lift', 'closed')]).toEqual([4, 8, 3, 2]);
    expect(find('run', '3A')).toMatchObject({ status: 'closed', raw_status: 'Lumetuksessa valmis 60%' });
    expect(find('run', '3B')?.status).toBe('open');
    expect(find('lift', '2')?.status).toBe('closed');
  });
});
