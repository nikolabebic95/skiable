import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('foretblanche'), loadResortConfig('foretblanche'));
const count = (kind: string, sector: string) => items.filter((i) => i.kind === kind && i.sector === sector).length;

describe('foretblanche adapter', () => {
  it('reads the runs and lifts of both stations', () => {
    expect([count('run', 'Vars'), count('lift', 'Vars')]).toEqual([73, 18]);
    expect([count('run', 'Risoul'), count('lift', 'Risoul')]).toEqual([43, 16]);
    expect(items.filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual(['R15 Combals', 'R9 Clos Chardon']);
  });

  it('reads the Eyssina park, but no other', () => {
    expect(items.filter((i) => /eyssina|park|boardercross/i.test(i.source_name) && i.kind === 'run').map((i) => i.source_name)).toHaveLength(8);
  });

  it('tells runs with the same name in both stations apart', () => {
    const named = (name: RegExp) => items.filter((i) => i.kind === 'run' && name.test(i.source_name)).map((i) => i.source_name);
    expect(named(/^li[eè]vre/i)).toEqual(['LIEVRE (Vars)', 'Lievre (Risoul)']);
    expect(named(/^col sans nom/i)).toEqual(['COL SANS NOM (Vars)', 'Col Sans Nom (Risoul)']);
  });
});
