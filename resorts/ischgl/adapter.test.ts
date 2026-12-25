import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import { itemKey } from '../../scripts/lib/match.ts';

const items = adapter.parse(loadFixtures('ischgl'), loadResortConfig('ischgl'));
const find = (key: string) => items.find((i) => itemKey(i) === key);

describe('ischgl adapter', () => {
  it('reads every run and lift with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run'), count('run', 'open'), count('lift'), count('lift', 'open')]).toEqual([89, 64, 46, 43]);
    expect(new Set(items.map(itemKey)).size).toBe(items.length);
  });

  it('keeps a piste and a ski route with the same number apart', () => {
    expect(find('run:40a R_32752')?.status).toBe('open');
    expect(find('run:40a R_32753')?.status).toBe('closed');
    expect(find('run:40a')).toBeUndefined();
  });

  it('takes the number of 13a from the number field and leaves practice slopes unnumbered', () => {
    expect(find('run:13a')?.source_name).toMatch(/piste eleven/i);
    expect(items.find((i) => i.source_name === 'Musella')?.source_id).toBeUndefined();
  });
});
