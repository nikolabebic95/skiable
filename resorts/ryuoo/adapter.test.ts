import { expect, it } from 'vitest';
import adapter from './adapter.ts';
import { loadFixtures } from '../../scripts/lib/fixtures.ts';
import { loadResortConfig } from '../../scripts/lib/resorts.ts';

const raw = loadFixtures('ryuoo');
const parse = (html: string) => adapter.parse({ official: html }, loadResortConfig('ryuoo'));

it('reads the lifts and courses before opening', () => {
  const items = parse(raw.official!);
  const count = (kind: string, status: string) => items.filter((i) => i.kind === kind && i.status === status).length;
  expect([count('lift', 'open'), count('lift', 'closed'), count('run', 'open'), count('run', 'closed')]).toEqual([0, 8, 8, 6]);
  expect(items.find((i) => i.source_name === 'Base Lift')).toMatchObject({ status: 'closed', basis: 'being prepared to open' });
  expect(items.find((i) => i.source_name === 'Red chair')).not.toHaveProperty('basis');
  expect(items.find((i) => i.source_name === 'Aコース')).toMatchObject({ kind: 'run', status: 'open' });
});

it('takes a running lift as open', () => {
  expect(parse(raw.official!.replace('準備中', '運行中')).find((i) => i.source_name === 'Base Lift')?.status).toBe('open');
});
