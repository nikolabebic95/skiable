import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const page = loadFixtures('7laux').official;
const parse = (official: string) => adapter.parse({ official }, loadResortConfig('7laux'));
const items = parse(page);
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('7laux adapter', () => {
  it('reads the runs and lifts of the alpine sectors, freeski and the snowpark', () => {
    expect(items.filter((i) => i.kind === 'run')).toHaveLength(60);
    expect(items.filter((i) => i.kind === 'lift')).toHaveLength(22);
    expect([...new Set(items.map((i) => i.sector))]).toEqual(['Prapoutel', 'Pipay', 'Pleynet', 'Freeski', 'Snowpark']);
  });

  it('reads planned openings and the closed sign as closed, and an unreported run as unknown', () => {
    expect(find('TSD Chamois')).toMatchObject({ kind: 'lift', status: 'closed', raw_status: 'Ouverture prévue', basis: 'planned to open' });
    expect(find('TSF Lac')).toMatchObject({ kind: 'lift', status: 'closed', raw_status: 'Fermé' });
    expect(find('Jasse')).toMatchObject({ kind: 'run', status: 'unknown', raw_status: 'Non renseigné' });
  });

  it('reads the sign by its text, not its class', () => {
    const changed = (alt: string) => find('TSF Lac', parse(page.replaceAll('alt="Fermé — Closed / Gesperrt / Chiuso"', `alt="${alt}"`)));
    expect(changed('Ouvert — Open / Geöffnet / Aperto')).toMatchObject({ status: 'open', raw_status: 'Ouvert' });
    expect(changed('Autre')?.status).toBe('unknown');
  });

  it.each([
    ['open', 'open'],
    ['delayed', 'closed'],
    ['out_of_period', 'closed'],
    ['new', 'unknown'],
  ])('reads state-%s as %s', (state, status) => {
    const changed = parse(page.replaceAll('state-undef', `state-${state}`));
    expect(find('Jasse', changed)?.status).toBe(status);
  });

  it('fails when no item has a state', () => {
    expect(() => parse(page.replace(/state-\w+/g, 'state-undef').replaceAll('trail-closed-sign', ''))).toThrow('no runs with a state');
    expect(() => parse('<html></html>')).toThrow('7laux');
  });
});
