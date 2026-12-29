import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('konjiam');
const raw = loadFixtures('konjiam');
const parse = (official = raw.official) => adapter.parse({ official }, config);
const names = (kind: string, status: string, from = parse()) => from.filter((i) => i.kind === kind && i.status === status).map((i) => i.source_name);

describe('konjiam adapter', () => {
  it('reads the slopes and lifts, in English and without their former names', () => {
    expect(names('run', 'open')).toEqual(['gram', 'ixi O', 'ThinQ 2']);
    expect(names('run', 'closed')).toEqual(['ThinQ 1', 'HOM-BOT 1/2', 'HOM-BOT 3', 'HOM-BOT 4', 'CNP 1', 'CNP 2']);
    expect(names('lift', 'open')).toEqual(['gram', 'ixi O', 'ThinQ']);
    expect(names('lift', 'closed')).toEqual(['HOM-BOT', 'CNP']);
  });

  it('reads the daytime state, not the evening one', () => {
    const evening = raw.official.replace('<td>초급</td><td class="open">Open</td>', '<td>초급</td><td class="close">Close</td>');
    expect(names('run', 'open', parse(evening))).toEqual(['ixi O', 'ThinQ 2']);
  });

  it("doesn't guess at a new state, and refuses a page it can't read", () => {
    expect(names('run', 'unknown', parse(raw.official.replace('<td>초급</td><td class="open">Open</td>', '<td>초급</td><td>점검</td>')))).toEqual(['gram']);
    expect(() => parse(raw.official.replace(/<th class="td-lift">.*?<\/th>/, ''))).toThrow('4 lifts but 5 states');
    expect(() => parse('<html></html>')).toThrow('konjiam: lifts');
  });
});
