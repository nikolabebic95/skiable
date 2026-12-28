import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const items = adapter.parse(loadFixtures('saasfee'), loadResortConfig('saasfee'));

describe('saasfee adapter', () => {
  it('takes Saas-Grund and Saas-Balen from Infosnow only', () => {
    const grund = items.filter((i) => i.sector === 'Saas-Grund');
    expect(grund.filter((i) => i.kind === 'run')).toHaveLength(13);
    expect(grund.filter((i) => i.kind === 'lift')).toHaveLength(8);
    const rest = items.filter((i) => i.sector !== 'Saas-Grund');
    expect(rest.filter((i) => /kreuzboden|hohsaas|weissmies|balen/i.test(i.source_name))).toEqual([]);
  });

  it('keeps the two runs 02 and the two runs 04 of Saas-Fee apart', () => {
    const ids = items.map((i) => i.source_id);
    expect(ids).toEqual(expect.arrayContaining(['02 R_49681', '02 R_49687', '04 R_49722', '04 R_49723']));
    expect(ids).not.toContain('02');
  });
});
