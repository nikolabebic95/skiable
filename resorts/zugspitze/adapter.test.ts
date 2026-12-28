import { describe, expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const config = loadResortConfig('zugspitze');
const raw = loadFixtures('zugspitze');
const items = adapter.parse(raw, config);
const names = (kind: string, from = items) => from.filter((i) => i.kind === kind).map((i) => i.source_name);

describe('zugspitze adapter', () => {
  it('reads the lifts without their letters and types; only the train was running', () => {
    expect(names('lift')).toEqual(['Seilbahn Zugspitze', 'Gletscherbahn', 'Sonnenkar', 'Bayerische Zugspitzbahn', 'Weißes Tal', 'Wetterwandeck', 'Brunntal']);
    expect(items.filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual(['Bayerische Zugspitzbahn']);
  });

  it('has the 12 runs of the official list: not 12 and 13 from the feed, but 30 from the page', () => {
    const numbers = items.filter((i) => i.kind === 'run').map((i) => Number(i.source_id)).sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 30]);
    expect(items.at(-1)).toMatchObject({ source_name: '30 Abfahrt Riffelriß', status: 'closed' });
  });

  it('works without the page, leaving out run 30', () => {
    expect(adapter.parse({ intermaps: raw.intermaps }, config)).toHaveLength(items.length - 1);
  });

  it('finds the hours of lifts the page calls something else', () => {
    const open = (html: string, name: string) =>
      html.replace(`${name}</div>`, `${name}</div><div class="status-list__time">open, 08:30 a.m. – 4:15 p.m.</div>`);
    const page = ['Cable car Zugspitze', 'Gletscherbahn cable car', 'Sonnenkar (6er-Sesselbahn)', 'Skilift Weißes Tal', 'Brunntallift'].reduce(open, raw.hours);
    const withHours = adapter.parse({ ...raw, hours: page }, config).filter((i) => i.hours);
    expect(withHours.map((i) => i.source_name)).toEqual(['Seilbahn Zugspitze', 'Gletscherbahn', 'Sonnenkar', 'Weißes Tal', 'Brunntal']);
    expect(withHours[0].hours).toEqual({ opens: '08:30', closes: '16:15' });
  });
});
