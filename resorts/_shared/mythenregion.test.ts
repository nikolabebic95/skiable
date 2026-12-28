import { describe, expect, it } from 'vitest';
import { mythenregionAdapter, type MythenArea } from './mythenregion.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const AREAS: MythenArea[] = ['ibergeregg', 'brunniholzegg', 'brunnihaggenegg'];
const page = loadFixtures('ibergeregg').mythenregion;
const parse = (area: MythenArea, mythenregion = page) => mythenregionAdapter(area).parse({ mythenregion }, loadResortConfig(area));
const names = (area: MythenArea, kind: string) => parse(area).filter((i) => i.kind === kind).map((i) => i.source_id ?? i.source_name);

describe('mythenregionAdapter', () => {
  it('puts every lift and piste on the page in exactly one of the three resorts', () => {
    const listed = [...page.matchAll(/<td class="\w+ (?:slope|icon-(?:gondola|ropeway|tbar|foerderband))\b[^>]*>\s*([^<]*?)\s*</g)].map((m) => m[1].replace('&amp;', '&'));
    expect(listed).toHaveLength(17 + 41);
    expect(AREAS.flatMap((area) => parse(area)).map((i) => i.source_name).sort()).toEqual(listed.sort());
  });

  it('gives each resort its own', () => {
    expect(AREAS.map((area) => names(area, 'lift').length)).toEqual([7, 7, 3]);
    expect(names('brunnihaggenegg', 'run').sort()).toEqual(['54', '55', '56', '57', '58', '59', '60', '61']);
    expect(names('brunniholzegg', 'run')).toEqual(['22', '30', '31', '32', '34', '35', '37', '38', '40', '41', '42', '43', '44', '45']);
  });

  it('reads the states, with a piste in preparation as closed', () => {
    const run = (id: string) => parse('ibergeregg').find((i) => i.source_id === id);
    expect(run('4')?.status).toBe('open');
    expect(run('15')?.status).toBe('closed');
    expect(run('6')).toMatchObject({ status: 'closed', raw_status: 'prepare' });
    expect(parse('ibergeregg', page.replace('closed slope red" data-slope="15"', 'other slope red" data-slope="15"')).find((i) => i.source_id === '15')?.status).toBe('unknown');
  });

  it('gives no id to the number two pistes share', () => {
    expect(names('ibergeregg', 'run')).toEqual(expect.arrayContaining(['Grossenboden - Parkplatz Altberg - Handgruobi', 'St. Karl - Handgruobi']));
    expect(names('ibergeregg', 'run')).not.toContain('11');
  });

  it('is asked for once: the three resorts have the same URL', () => {
    expect(new Set(AREAS.map((area) => loadResortConfig(area).status_sources[0].url)).size).toBe(1);
  });

  it('throws on unrecognised input', () => {
    expect(() => mythenregionAdapter('ibergeregg').parse({}, loadResortConfig('ibergeregg'))).toThrow(/missing/);
    expect(() => parse('ibergeregg', '<html></html>')).toThrow(/no lifts/);
    expect(() => parse('ibergeregg', page.replace('<h1>Pisten', '<h1>Wege'))).toThrow(/no runs/);
  });
});
