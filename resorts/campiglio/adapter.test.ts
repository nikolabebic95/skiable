import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('campiglio');
const raw = loadFixtures('campiglio');
const items = adapter.parse(raw, config);
const lifts = items.filter((i) => i.kind === 'lift');
const runs = items.filter((i) => i.kind === 'run');

describe('campiglio adapter', () => {
  it('reads the three areas, on 25 Dec 2026', () => {
    expect(lifts).toHaveLength(58);
    expect(runs).toHaveLength(110);
    expect(lifts.filter((l) => l.status === 'open')).toHaveLength(55);
    expect(runs.filter((r) => r.status === 'open')).toHaveLength(96);
    expect(new Set(items.map((i) => i.sector))).toEqual(new Set(['Madonna di Campiglio', 'Pinzolo', 'Folgarida Marilleva']));
    expect(runs.find((r) => r.source_id === '88')).toMatchObject({ source_name: 'Fis 3-TRE', status: 'open' });
    expect(runs.find((r) => r.source_id === '1')).toMatchObject({ source_name: 'Nera Folgarida', status: 'closed' });
  });

  it('gives lifts their hours', () => {
    expect(lifts.find((l) => l.source_id === '35')?.hours).toEqual({ opens: '08:30', closes: '16:30' });
  });

  it('drops numbers that several rows share', () => {
    expect(lifts.filter((l) => !l.source_id).map((l) => l.source_name)).toEqual(['Tapis Roulant Biancaneve', 'Tapis Roulant - Fiocco di neve']);
    expect(runs.filter((r) => r.source_name.startsWith('Tulot')).map((r) => r.source_id)).toEqual([undefined, undefined]);
  });

  it('lists the gondola in two areas once, as unknown when they disagree', () => {
    const gondola = lifts.filter((l) => l.source_id === '72');
    expect(gondola).toHaveLength(1);
    expect(gondola[0].status).toBe('open');
    const html = raw.lifts.replace(/(data-index="2388"[\s\S]*?td-state[\s\S]*?>\s*)Open/, '$1Closed');
    expect(html).not.toBe(raw.lifts);
    expect(adapter.parse({ ...raw, lifts: html }, config).find((i) => i.kind === 'lift' && i.source_id === '72')?.status).toBe('unknown');
  });

  it('throws on unrecognised input', () => {
    expect(() => adapter.parse({ ...raw, slopes: '<html></html>' }, config)).toThrow(/unrecognised/);
    expect(() => adapter.parse({ lifts: raw.lifts }, config)).toThrow(/missing/);
  });
});
