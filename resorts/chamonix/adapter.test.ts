import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('chamonix'), loadResortConfig('chamonix'));
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;

describe('chamonix adapter', () => {
  it('counts the same runs and lifts as the site of the operator', () => {
    expect([count('run', 'open'), count('run')]).toEqual([68, 74]);
    expect([count('lift', 'open'), count('lift')]).toEqual([34, 34]);
  });

  it('leaves out the ski areas of the bulletin that are not part of the resort', () => {
    expect([...new Set(items.map((i) => i.sector))].sort()).toEqual(['BREVENT', 'DOMAINE DE BALME', 'FLEGERE', 'GRANDS MONTETS']);
  });
});
