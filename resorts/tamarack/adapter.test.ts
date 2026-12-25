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

describe('Tamarack adapter', () => {
  it("agrees with the page's own totals: 27 runs and 3 lifts open", () => {
    expect([count('run', 'open'), count('run')]).toEqual([27, 64]);
    expect([count('lift', 'open'), count('lift')]).toEqual([3, 7]);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('reads lifts with their hours, and trails', () => {
    expect(get('lift', 'Summit Express')).toMatchObject({ status: 'open', hours: { opens: expect.any(String), closes: expect.any(String) } });
    expect(get('lift', 'Wildwood Express')).toMatchObject({ status: 'closed' });
    expect(get('run', 'Lower Serenity')).toMatchObject({ status: 'open' });
    expect(get('run', 'Upper Encore')).toMatchObject({ status: 'closed' });
  });

  it('leaves a state it does not know as unknown', () => {
    expect(parse(html.replace(/>\s*Open\s*</g, '>On Hold<')).map((i) => i.status)).not.toContain('open');
  });

  it("reads the later of the lifts' and trails' update times", () => {
    expect(adapter.sourceChangedAt!({ official: html }, config)).toBe('2026-12-25T08:59:00');
  });

  it('refuses a missing or empty page', () => {
    expect(() => adapter.parse({}, config)).toThrow(/missing "official"/);
    expect(() => parse('<html><body></body></html>')).toThrow(/tamarack: no/);
  });
});
