import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('beitostolen');
const config = loadResortConfig('beitostolen');
const items = adapter.parse(raw, config, undefined, '2026-12-28');

describe('beitostolen adapter', () => {
  it('reads every lift and run with its state', () => {
    const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
    expect([count('lift'), count('lift', 'open'), count('run'), count('run', 'open')]).toEqual([7, 5, 23, 15]);
    const status = (name: string) => items.find((i) => i.source_name === name)?.status;
    expect(['Beitoheisen i Raudalen', 'Turisten i Raudalen', 'Olabakken'].map(status)).toEqual(['open', 'open', 'open']);
    expect(['Carlheisen', 'Direkten i Raudalen'].map(status)).toEqual(['closed', 'closed']);
  });

  it('reads the hours of the day', () => {
    expect(adapter.hours(raw, config, '2026-12-28')).toEqual([{ opens: '09:30', closes: '15:30', from: '2026-12-28', to: '2026-12-28' }]);
  });
});
