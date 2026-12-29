import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';

const raw = loadFixtures('lescontamines');
const items = adapter.parse(raw);
const find = (name: string, from = items) => from.find((i) => i.source_name === name);

describe('lescontamines adapter', () => {
  it('reads the runs and lifts, without the snow park and the sectors', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('run', 'open'), count('run')]).toEqual([39, 49]);
    expect([count('lift', 'open'), count('lift')]).toEqual([0, 25]);
    expect(items.filter((i) => /LUDOPARK|SECTEUR/.test(i.source_name))).toEqual([]);
  });

  it('shows a planned lift as closed, with its hours', () => {
    expect(find('TC DE MONTJOIE LAY')).toMatchObject({ status: 'closed', basis: 'planned to open', hours: { opens: '08:50', closes: '17:00' }, sector: 'MONTJOIE' });
  });

  it("doesn't guess at a state it doesn't know", () => {
    const official = raw.official.replace(/("TK_DES_LOYERS": \{"Type":"TK","Etat":)"F"/, '$1"X"');
    expect(find('TK DES LOYERS', adapter.parse({ official }))).toMatchObject({ status: 'unknown', raw_status: 'X' });
  });

  it('takes the time of the last change from the items', () => {
    expect(adapter.sourceChangedAt(raw)).toBe('2026-12-28T16:18:00.000Z');
  });
});
