import { describe, expect, it } from 'vitest';
import { mowiAdapter } from './mowi.ts';
import type { ResortConfig } from '../../scripts/lib/types.ts';

const config = { id: 'test' } as ResortConfig;
const LIFT = { name: 'Signal', primaryService: 'ski_lift', isOpen: true };
const RUN = { name: 'Standard', typology: 'alpine_skiing', isOpen: true };
const parse = (pois: object, tracks: object) => mowiAdapter().parse({ mowi: JSON.stringify({ pois: { list: pois }, tracks: { list: tracks } }) }, config);

describe('Mowi adapter', () => {
  it('reads lifts and pistes, and leaves out everything else', () => {
    const items = parse(
      { a: { ...LIFT, primaryService: 'aerialway_gondola' }, b: { ...LIFT, name: 'Chez Max', primaryService: 'restaurant' } },
      { c: { ...RUN, isOpen: false }, d: { ...RUN, name: 'Loipe', typology: 'nordic_skiing' } },
    );
    expect(items).toEqual([
      { kind: 'lift', source_name: 'Signal', status: 'open', raw_status: 'isOpen: true' },
      { kind: 'run', source_name: 'Standard', status: 'closed', raw_status: 'isOpen: false' },
    ]);
  });

  it("gives runs that share a name Mowi's id", () => {
    const runs = parse({ a: LIFT }, { b: RUN, c: { ...RUN, isOpen: false }, d: { ...RUN, name: 'Other' } }).slice(1);
    expect(runs.map((r) => [r.source_id, r.status])).toEqual([['b', 'open'], ['c', 'closed'], [undefined, 'open']]);
  });

  it.each([null, undefined, 'yes'])("doesn't guess what isOpen: %s means", (isOpen) => {
    expect(parse({ a: LIFT }, { b: { ...RUN, isOpen } })[1].status).toBe('unknown');
  });

  it('throws when the lifts or the runs are missing', () => {
    expect(() => parse({}, { b: RUN })).toThrow('no lifts');
    expect(() => parse({ a: LIFT }, {})).toThrow('no runs');
  });
});
