import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('vogel');
const raw = loadFixtures('vogel');
const items = adapter.parse(raw, config);
const find = (kind: string, name: string) => items.find((i) => i.kind === kind && i.source_name === name);

describe('vogel adapter', () => {
  it('parses all lifts and runs, closed on 25 Dec 2026', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(9);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(15);
    expect(items.every((i) => i.status === 'closed')).toBe(true);
  });

  it('keeps the Slovenian names and the lift hours', () => {
    expect(find('lift', 'štirisedežnica Brunarica')?.hours).toEqual({ opens: '08:00', closes: '15:00' });
    expect(find('lift', 'gondola / nihalka')?.hours).toBeUndefined();
    expect(find('run', 'Kratki plaz')?.source_id).toBe('7');
    expect(find('run', 'Kratki plaz - obvoznica')?.source_id).toBe('8');
    expect(find('run', 'Žagarjev graben')?.source_id).toBe('13');
  });

  it('reads the green circle, as text or as an image, as open and anything else as unknown', () => {
    const cells = ['🟢', '<img alt=🟢>', '🟠'];
    const html = raw.razmere.replace(/<td>🔴<\/td>/g, (cell) => (cells.length ? `<td>${cells.shift()}</td>` : cell));
    expect(adapter.parse({ razmere: html }, config).slice(0, 4).map((i) => i.status)).toEqual(['open', 'open', 'unknown', 'closed']);
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ razmere: '<html></html>' }, config)).toThrow(/vogel/);
    expect(() => adapter.parse({}, config)).toThrow(/missing/);
  });
});
