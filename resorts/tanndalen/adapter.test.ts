import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('tanndalen');
const raw = loadFixtures('tanndalen');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_id);

// The page of the evening of 2026-12-28.
describe('tanndalen adapter', () => {
  it('reads the lifts', () => {
    expect(names('lift', 'closed')).toEqual(['L1', 'S1', 'S2', 'S3']);
    expect(names('lift', 'open')).toHaveLength(14);
    expect(items).toHaveLength(18);
    expect(items[0].source_name).toBe('Lången');
  });

  it('counts an icon it does not know as unknown', () => {
    expect(adapter.parse({ official: raw.official.replace('fa-times', 'fa-clock') }, config)[0].status).toBe('unknown');
  });

  it('reads the update time', () => {
    expect(adapter.sourceChangedAt?.(raw, config)).toBe('2026-12-28T10:00:30');
  });

  it('throws on a page it does not recognise', () => {
    expect(() => adapter.parse({ official: '<html><body>nope</body></html>' }, config)).toThrow(/tanndalen/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
