import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('ponteditonale');
const raw = loadFixtures('ponteditonale');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');

/** The runs page with other state classes on the row of one run. */
function withState(name: string, state: string) {
  const at = raw.runs.search(new RegExp(`>\\s*${name}\\s*<`));
  const row = raw.runs.lastIndexOf('<tr', at);
  return { ...raw, runs: raw.runs.slice(0, row) + raw.runs.slice(row).replace(/is-(open|closed)/, state) };
}
const status = (from: typeof items, name: string) => from.find((i) => i.kind === 'run' && i.source_name === name)?.status;

describe('ponteditonale adapter', () => {
  it('reads lifts and runs, on 25 Dec 2026', () => {
    expect(lifts).toHaveLength(29);
    expect(runs).toHaveLength(46);
    expect(lifts.filter((l) => l.status === 'closed').map((l) => l.source_name)).toEqual(["Corno d'Aola-Angelo", 'Campo Scuola Cida']);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(32);
    expect(items.every((i) => i.sector)).toBe(true);
  });

  it('keeps the states of the Presanella twins, which are one line, when they disagree', () => {
    expect([status(items, 'Presanella'), status(items, 'Presanella I')]).toEqual(['open', 'open']);
    const changed = adapter.parse(withState('Presanella I', 'is-closed'), config);
    expect([status(changed, 'Presanella'), status(changed, 'Presanella I')]).toEqual(['open', 'closed']);
  });

  it('calls twin runs with two lines unknown when they disagree', () => {
    expect(status(items, 'Valena')).toBe(status(items, 'Valena I'));
    const other = status(items, 'Valena') === 'open' ? 'is-closed' : 'is-open';
    const changed = adapter.parse(withState('Valena I', other), config);
    expect([status(changed, 'Valena'), status(changed, 'Valena I')]).toEqual(['unknown', 'unknown']);
  });

  it('calls a row without a known state unknown', () => {
    expect(status(adapter.parse(withState('Alpino', 'is-pending'), config), 'Alpino')).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ ...raw, runs: '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({ lifts: raw.lifts }, config)).toThrow(/missing/);
  });
});
