import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('o2');
const raw = loadFixtures('o2');
const parse = (official = raw.official) => adapter.parse({ official }, config);
const names = (status: string, from = parse()) => from.filter((i) => i.status === status).map((i) => i.source_name);

describe('o2 adapter', () => {
  it('reads the daytime state of the slopes, without the sledging hill and parks', () => {
    expect(names('open')).toEqual(['DREAM1', 'DREAM2', 'HAPPY', 'GLORY2']);
    expect(names('closed')).toEqual(['HEAD', 'GLORY1', 'GLORY3', 'PASSION1', 'PASSION2', 'CHALLENGE1', 'CHALLENGE2', 'CHALLENGE3']);
  });

  it('gives the day from the morning to the end of the afternoon', () => {
    expect(adapter.hours!(raw, config)).toEqual([{ opens: '09:00', closes: '16:30' }]);
  });

  it("doesn't guess at a new picture, and refuses tables that don't line up", () => {
    expect(names('unknown', parse(raw.official.replace('icon_slope_open.jpg', 'icon_slope_ready.jpg')))).toEqual(['DREAM1']);
    expect(() => parse(raw.official.replace(/<tr class="slopeFacil">.*?<\/tr>/, ''))).toThrow('14 slopes but 15 states');
    expect(() => parse('<html></html>')).toThrow('o2: slopes');
  });
});
