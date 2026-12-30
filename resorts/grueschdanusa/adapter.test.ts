import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('grueschdanusa');
const raw = loadFixtures('grueschdanusa');
const items = adapter.parse(raw, config);
const names = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

describe('grueschdanusa adapter', () => {
  it('reads the lifts and runs, without the restaurants and parks', () => {
    expect(names('lift', 'closed')).toEqual(['Vacca']);
    expect(names('lift', 'open')).toHaveLength(9);
    expect(names('run', 'closed')).toEqual(['Vacca (7)', 'Herbstgaden (8)', 'Talabfahrt Vacca (9)', 'FIS-Hang (5)']);
    expect(names('run', 'open')).toContain('Danusa Links');
    expect(items).toHaveLength(25);
  });

  it('gives a state it has not seen as unknown', () => {
    expect(adapter.parse({ official: raw.official.replace('title="Offen"', 'title="In Vorbereitung"') }, config)[0].status).toBe('unknown');
  });

  it('has no state for the practice carpets when they disagree', () => {
    const official = raw.official.replace(/(Förderband Ovo[^]*?title=)"Offen"/, '$1"Geschlossen"');
    const carpets = adapter.parse({ official }, config).filter((i) => i.source_name.startsWith('Förderband'));
    expect(carpets.map((i) => i.status)).toEqual(['unknown', 'unknown', 'unknown', 'unknown']);
  });

  it('dates the states by the snow report, and works without it', () => {
    expect(adapter.sourceChangedAt!(raw, config)).toBe('2026-12-28T04:05:00');
    expect(adapter.sourceChangedAt!({ official: raw.official }, config)).toBeUndefined();
  });

  it('fails when the page has no lists', () => {
    expect(() => adapter.parse({ official: '<html></html>' }, config)).toThrow('no lifts');
    expect(() => adapter.parse({}, config)).toThrow('missing');
  });
});
