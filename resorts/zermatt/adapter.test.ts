import { describe, expect, it, vi } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';
import type { SourceItem } from '../../scripts/lib/types.ts';

const config = loadResortConfig('zermatt');
const raw = loadFixtures('zermatt');
const items = adapter.parse(raw, config);
const swiss = items.filter((i) => i.sector === 'Zermatt');
const italian = items.filter((i) => i.sector !== 'Zermatt');
const infosnow = items.filter((i) => i.source_key !== 'cervinia');
const cervinia = items.filter((i) => i.source_key === 'cervinia');

describe('zermatt adapter', () => {
  it('takes the Swiss side from Infosnow and the Italian side from Cervinia', () => {
    // Taken at 18:00, when only the Gornergrat railway was running.
    expect(swiss.filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual([
      'Zermatt - Riffelalp',
      'Riffelalp - Riffelberg',
      'Riffelberg - Rotenboden',
      'Rotenboden - Gornergrat',
    ]);
    expect(swiss.some((i) => /Cielo Alto|Salette|Bontadini/.test(i.source_name))).toBe(false);
    expect(new Set(italian.map((i) => i.sector))).toEqual(new Set(['Breuil-Cervinia', 'Valtournenche']));
    expect(items.filter((i) => i.status === 'unknown')).toEqual([]);
  });

  it('takes only the Italian pistes that Cervinia leaves out from Infosnow', () => {
    const extra = infosnow.filter((i) => i.sector !== 'Zermatt');
    expect(extra).toHaveLength(15);
    expect(extra.map((i) => i.source_name)).toEqual(expect.arrayContaining(['3bis Falliniere', '12 Muro Europa', '1b Trecar']));
    // Each sector numbers its own pistes.
    const piste = (i: SourceItem) => `${i.kind} ${i.sector} ${i.source_name.split(' ')[0].toLowerCase()}`;
    const listed = new Set(cervinia.map(piste));
    expect(extra.filter((i) => listed.has(piste(i)))).toEqual([]);
  });

  describe('piste titles', () => {
    const titled = (title: string) => {
      const slopes = raw.slopes.replace(/(\d\w*(?:\.\d)?) +&bull; ([^<]+)<\/div>/g, title);
      expect(slopes).not.toBe(raw.slopes);
      return adapter.parse({ slopes }, config);
    };

    it('reads the daytime form, with a tag in it', () => {
      expect(titled('$1 <span style="padding-left:5px;">&bull;</span>$2</button>')).toEqual(infosnow.filter((i) => i.kind === 'run'));
    });

    it.each(['$1</div>', '$1 <span>&bull;</span></button>'])('finds every Swiss piste by id when only its number is listed: %s', (title) => {
      const pistes = (all: SourceItem[]) => all.filter((i) => i.kind === 'run' && i.sector === 'Zermatt');
      expect(pistes(swiss).length).toBeGreaterThan(70);
      expect(pistes(titled(title))).toEqual(pistes(swiss));
    });
  });

  it('leaves out the entries for whole areas', () => {
    expect(italian.filter((i) => /^(cervinia|valtournenche)$/i.test(i.source_name))).toEqual([]);
  });

  it('reads the states of the Italian side', () => {
    const open = raw.cervinia.replace(/("nom":\s*"Cretaz[^}]*?"etat":\s*)"F"/, '$1"O"');
    expect(open).not.toBe(raw.cervinia);
    expect(adapter.parse({ ...raw, cervinia: open }, config).filter((i) => i.source_key === 'cervinia' && i.status === 'open')).toHaveLength(1);
  });

  it('shows one side when the other fails, and fails only when both do', () => {
    const failed = vi.fn();
    expect(adapter.parse({ cervinia: raw.cervinia }, config, failed)).toEqual(cervinia);
    expect(adapter.parse({ lifts: raw.lifts, slopes: raw.slopes }, config, failed)).toEqual(infosnow);
    expect(failed).not.toHaveBeenCalled();
    expect(adapter.parse({ ...raw, cervinia: '<html>' }, config, failed)).toEqual(infosnow);
    expect(failed.mock.calls).toEqual([['cervinia', expect.stringContaining('not JSON')]]);
    expect(() => adapter.parse({ cervinia: '<html>' }, config)).toThrow(/not JSON/);
    expect(() => adapter.parse({}, config)).toThrow(/no source answered/);
  });

  it('says when Cervinia last changed', () => {
    expect(adapter.sourceChangedAt(raw, config)).toBe('2026-12-25T16:42');
  });
});
