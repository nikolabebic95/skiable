import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('hafjell');
const parse = (fnugg: string) => adapter.parse({ fnugg }, loadResortConfig('hafjell'), undefined, '2026-12-28');
const items = parse(raw.fnugg);

describe('hafjell adapter', () => {
  it('reads every lift and run', () => {
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(18);
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(68);
    expect(items.every((i) => i.status !== 'unknown')).toBe(true);
  });

  it('has no state for the halves of 5 and of 13 when they disagree, and leaves other sections alone', () => {
    const changed = JSON.parse(raw.fnugg);
    const slopes: { name: string; status: string }[] = changed.hits.hits[0]._source.slopes.list;
    for (const slope of slopes) if (/^(?:5|13|24)[ab]\b/.test(slope.name)) slope.status = /^\d+a/.test(slope.name) ? '1' : '0';
    const states = parse(JSON.stringify(changed)).filter((i) => /^(?:5|13|24)[ab]$/.test(i.source_id ?? '')).map((i) => `${i.source_id} ${i.status}`).sort();
    expect(states).toEqual(['13a unknown', '13b unknown', '24a open', '24b closed', '5a unknown', '5b unknown']);
  });
});
