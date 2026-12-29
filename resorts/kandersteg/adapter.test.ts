import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { ItemStatus } from '../../scripts/lib/types.ts';

const config = loadResortConfig('kandersteg');
const raw = loadFixtures('kandersteg');
const items = adapter.parse(raw, config);
const names = (kind: string, status: ItemStatus) => items.filter((i) => i.kind === kind && i.status === status).map((i) => (i.source_id ? `${i.source_id} ${i.source_name}` : i.source_name));

describe('kandersteg adapter', () => {
  it('reads each lift and run once, and nothing else', () => {
    expect(names('lift', 'open')).toEqual(['Gondelbahn', 'Kinder- und Anfängerpark Oeschiland', 'Skilift Bire', 'Skilift Wittenen']);
    expect(names('run', 'open')).toEqual(['2 Bire (blau)', '3 Wittenen (rot)']);
    expect(names('run', 'closed')).toEqual(['4 Bergstation–Bire (blau)', '5 Läger (blau)']);
    expect(items).toHaveLength(8);
  });

  it('has no state for a lift whose two rows differ', () => {
    const row = raw.official.split(/\r?\n/).find((l) => l.includes('Skilift Bire'))!;
    const page = { official: raw.official.replace(row, row.replace('open.png', 'closed.png')) };
    expect(adapter.parse(page, config).find((i) => i.source_name === 'Skilift Bire')).toMatchObject({ status: 'unknown', raw_status: 'closed / open' });
  });

  it('reads the hours and update time', () => {
    expect(items.find((i) => i.source_name === 'Skilift Wittenen')!.hours).toEqual({ opens: '09:30', closes: '16:15' });
    expect(adapter.updatedAt!(raw, config).toISOString()).toBe('2026-12-28T20:04:05.000Z');
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow();
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
