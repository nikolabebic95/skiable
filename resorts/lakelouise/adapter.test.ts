import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('lakelouise');
const items = adapter.parse(raw);
const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
const find = (kind: string, name: string, list = items) => list.find((i) => i.kind === kind && i.source_name === name);

describe('lakelouise adapter', () => {
  it('counts the lifts and runs of the report', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run', 'unknown')]).toEqual([99, 72, 0]);
    expect([count('lift', 'open'), count('lift', 'closed'), count('lift', 'unknown')]).toEqual([13, 0, 0]);
    expect(adapter.sourceChangedAt(raw)).toBe('2026-12-28T11:22:44-06:00');
  });

  it('goes by the state the page shows, not by "realtime", and leaves out the parks', () => {
    expect(raw.official).toContain('name="Magic Carpet" status="Open" realtime="Closed"');
    expect(find('lift', 'Magic Carpet')).toMatchObject({ status: 'open', raw_status: 'Open' });
    expect(find('run', 'Bearberry')?.status).toBe('closed');
    expect(items.some((i) => i.source_name === 'Sunny Tube Park')).toBe(false);
  });

  it("doesn't guess a state it doesn't know, and fails without any runs", () => {
    const odd = raw.official.replace('name="Magic Carpet" status="Open"', 'name="Magic Carpet" status="Standby"');
    expect(find('lift', 'Magic Carpet', adapter.parse({ official: odd }))?.status).toBe('unknown');
    expect(() => adapter.parse({ official: '<report/>' })).toThrow('no runs');
  });
});
