import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('eikedalen');
const config = loadResortConfig('eikedalen');
const items = adapter.parse(raw, config, undefined, '2026-12-28');

describe('eikedalen adapter', () => {
  it('reads every lift and run with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('lift'), count('lift', 'open'), count('run'), count('run', 'open')]).toEqual([8, 2, 12, 3]);
    const status = (name: string) => items.find((i) => i.source_name === name)?.status;
    expect(['Veraheisen', 'Tobiasheisen'].map(status)).toEqual(['open', 'open']);
    expect(['Fjellheisen', 'Bergensløypen'].map(status)).toEqual(['closed', 'closed']);
  });

  it('has no state for the twin lifts when they disagree', () => {
    const changed = JSON.parse(raw.fnugg);
    const lifts: { name: string; status: string }[] = changed.hits.hits[0]._source.lifts.list;
    lifts.find((l) => l.name.includes('Tvillingtrekk 1'))!.status = '1';
    const twins = adapter.parse({ fnugg: JSON.stringify(changed) }, config, undefined, '2026-12-28').filter((i) => i.source_name.startsWith('Tvilling'));
    expect(twins.map((i) => i.status)).toEqual(['unknown', 'unknown']);
  });

  it('reads the hours of the day', () => {
    expect(adapter.hours(raw, config, '2026-12-28')).toEqual([{ opens: '10:00', closes: '15:30', from: '2026-12-28', to: '2026-12-28' }]);
  });
});
