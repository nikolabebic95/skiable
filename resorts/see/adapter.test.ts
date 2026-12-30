import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('see'), loadResortConfig('see'));
const ids = (status: string) => items.filter((i) => i.kind === 'run' && i.status === status).map((i) => i.source_id);

describe('see adapter', () => {
  it("reads See's runs and lifts with their state", () => {
    expect(ids('open')).toHaveLength(22);
    expect(ids('closed').sort()).toEqual(['2', '35', '36', '41']);
    expect(ids('unknown')).toEqual([]);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(11);
  });
});
