import { expect, it } from 'vitest';
import { osmIds, skiAreaIds } from './openskidata.ts';

it('names a ski area by its Skimap.org id too, without counting that as an OpenStreetMap id', () => {
  const props = { sources: [{ type: 'openstreetmap', id: 'way/1' }, { type: 'skimap.org', id: '510' }] };
  expect(skiAreaIds(props)).toEqual(['way/1', 'skimap.org/510']);
  expect(osmIds(props)).toEqual(['way/1']);
});
