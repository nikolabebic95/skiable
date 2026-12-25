import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('skijuwel');
const raw = loadFixtures('skijuwel');
const items = adapter.parse(raw, config);
const runs = items.filter((i) => i.kind === 'run');
const lifts = items.filter((i) => i.kind === 'lift');

describe('skijuwel adapter', () => {
  it('reads both lift tables and the pistes, and nothing else', () => {
    expect(lifts).toHaveLength(42);
    expect(runs).toHaveLength(80);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(38);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(55);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('maps statuses and keeps lift codes and piste numbers as ids', () => {
    expect(lifts.find((l) => l.source_id === 'W15')).toMatchObject({ source_name: 'Acherfeldlift', status: 'open' });
    expect(lifts.find((l) => l.source_id === 'S5')).toMatchObject({ source_name: 'Thalerkogllift', status: 'closed' });
    expect(runs.find((r) => r.source_id === '41')?.status).toBe('open');
    expect(runs.find((r) => r.source_id === '41a')?.status).toBe('closed');
    const unnumbered = runs.find((r) => r.source_name === 'Stenzerabfahrt');
    expect(unnumbered?.status).toBe('open');
    expect(unnumbered?.source_id).toBeUndefined();
  });

  it('calls an icon it does not know unknown', () => {
    const page = raw.status.replaceAll('table__status--open', 'table__status--soon');
    expect(adapter.parse({ status: page }, config).filter((i) => i.status === 'unknown')).toHaveLength(38 + 55);
  });

  it('throws when a table is gone', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing "status"/);
    expect(() => adapter.parse({ status: raw.status.replace('Village lifts', 'Other') }, config)).toThrow(/"Village lifts"/);
  });
});
