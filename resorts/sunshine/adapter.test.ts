import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('sunshine');
const raw = loadFixtures('sunshine');
const items = adapter.parse(raw, config);
const count = (kind: string, status?: string) => items.filter((i) => i.kind === kind && (!status || i.status === status)).length;
const find = (name: string) => items.find((i) => i.source_name === name);

describe('sunshine adapter', () => {
  it('reads every lift and trail once', () => {
    expect([count('run', 'open'), count('run', 'closed'), count('run')]).toEqual([93, 46, 139]);
    expect([count('lift', 'open'), count('lift')]).toEqual([12, 12]);
    expect(find('Gondola')).toMatchObject({ status: 'open', hours: { opens: '08:00', closes: '17:30' } });
    expect(find('Delirium Dive')).toMatchObject({ status: 'closed' });
  });

  it("takes the chairs' hours, not the gondola's", () => {
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:30', closes: '16:30' }]);
  });

  it("keeps a groomed trail closed when the resort says it's closed", () => {
    expect(find('Scapegoat')).toMatchObject({ status: 'closed', sector: "Goat's Eye Mountain" });
  });

  it('reads standby as closed, and guesses at nothing else', () => {
    const page = (state: string) =>
      adapter.parse({ official: raw.official.replace(/(icon-status[^>]*>\s*<span[^>]*>\s*)Closed/g, `$1${state}`) }, config).find((i) => i.source_name === 'Scapegoat');
    expect(page('Standby')).toMatchObject({ status: 'closed', basis: 'on standby' });
    expect(page('Wind hold')).toMatchObject({ status: 'unknown', raw_status: 'Wind hold' });
  });

  it('refuses a page without the report', () => {
    expect(() => adapter.parse({ official: '<p>Maintenance</p>' }, config)).toThrow('sunshine: no runs');
  });
});
