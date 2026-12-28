import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import type { ResortConfig, SourceItem } from '../../scripts/lib/types.ts';

const html = readFileSync(new URL('./fixtures/official.html', import.meta.url), 'utf8');
const config = {} as ResortConfig;
const parse = (official: string) => adapter.parse({ official }, config);
const items = parse(html);
const get = (kind: SourceItem['kind'], name: string) => items.find((i) => i.kind === kind && i.source_name === name);
const count = (kind: SourceItem['kind'], status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('Mount Washington adapter', () => {
  it("agrees with the page's own totals: 66/97 runs and 9/10 lifts open", () => {
    expect([count('run', 'open'), count('run')]).toEqual([66, 97]);
    expect([count('lift', 'open'), count('lift')]).toEqual([9, 10]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('keeps a lift apart from the run of the same name, and halves of a run apart', () => {
    expect(get('lift', 'Whiskey Jack')).toMatchObject({ status: 'open' });
    expect(get('run', 'Schum\'s Delight Upper')).toMatchObject({ status: 'closed', sector: 'Sunrise' });
    expect(get('run', 'Eagle')).toMatchObject({ status: 'open', sector: 'Eagle' });
  });

  it('leaves a state it does not know as unknown', () => {
    const states = parse(html.replace(/(pgri-clist__pill--)open(">\s*)Open/g, '$1hold$2On Hold')).map((i) => i.status);
    expect(states).toContain('unknown');
    expect(states).not.toContain('open');
  });

  it('reads when the report was updated', () => {
    expect(adapter.sourceChangedAt!({ official: html }, config)).toBe('2026-12-25T07:32:00');
  });

  it('refuses a missing or empty page', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing "official"/);
    expect(() => parse('<html><body></body></html>')).toThrow(/mountwashington: no/);
  });
});
