import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

it('reads the lifts and courses of all ten ski areas', () => {
  const items = adapter.parse(loadFixtures('hakubavalley'), loadResortConfig('hakubavalley'));
  const inArea = (sector: string, kind: string) => items.filter((i) => i.sector === sector && i.kind === kind);
  expect(new Set(items.map((i) => i.source_key)).size).toBe(20);
  expect([items.filter((i) => i.kind === 'lift').length, items.filter((i) => i.kind === 'run').length]).toEqual([97, 157]);
  // As on Hakuba Valley's own page that night.
  expect(inArea('Happo-One', 'lift').filter((i) => i.basis === 'temporarily stopped')).toHaveLength(7);
  expect(inArea('Kashimayari', 'lift').filter((i) => i.status === 'open').map((i) => i.source_name)).toEqual(['第2ペアリフト', '第6クワッドリフト', '第7ペアリフト']);
  expect(inArea('Hakuba 47', 'run').find((i) => i.source_name === 'R-2(ルート2)')).toMatchObject({ status: 'open', source_key: 'courses_252' });
});
