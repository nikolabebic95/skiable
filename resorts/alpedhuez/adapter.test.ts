import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('alpedhuez'), loadResortConfig('alpedhuez'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('alpedhuez adapter', () => {
  it('reads the downhill runs and the lifts, and leaves out walks, parks and the coaster', () => {
    expect([count('run', 'open'), count('run')]).toEqual([0, 108]);
    expect([count('lift', 'open'), count('lift')]).toEqual([2, 61]);
    expect(items.some((i) => i.source_name === 'Luge sur rail')).toBe(false);
  });

  it('maps each state, and an unfamiliar one to unknown', () => {
    const row = (list: string, picture: string, name: string, state: string) =>
      `<table class="secteurListDetail" id="table${list}_1"><tr><td id="img"><img src="/img/${picture}"></td><td><div id="name">${name}</div><div class="plagesheures">09:00 - 16:30</div></td><td><div class="defaultColorEM">${state}</div></td></tr></table>`;
    const rows = ['Ouvert', 'Fermé', 'Fermé jusqu’à demain', "Hors période d'exploitation", 'En préparation'].map((s, i) => row('PISTE', 'b.png', `Run ${i}`, s));
    const html = `<div id="zoneAll">${rows.join('')}${row('REMONTEE', 'tc.png', 'Lift', 'Ouvert')}</div>`;
    const parsed = adapter.parse({ aten: html }, loadResortConfig('alpedhuez'));
    expect(parsed.map((i) => i.status)).toEqual(['open', 'closed', 'closed', 'closed', 'unknown', 'open']);
    expect(parsed[0].hours).toEqual({ opens: '09:00', closes: '16:30' });
  });
});
