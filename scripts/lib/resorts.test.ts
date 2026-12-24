import { expect, it } from 'vitest';
import { loadResort, resortIds, validateRunConvention } from './resorts.ts';

it('rejects a misspelt run_convention, which would silently colour a resort as if it were in Europe', () => {
  expect(() => validateRunConvention('north-america', 'resort.yaml')).toThrow(/run_convention "north-america"/);
  expect(() => validateRunConvention('japan', 'resort.yaml')).not.toThrow();
  expect(() => validateRunConvention(undefined, 'resort.yaml')).not.toThrow();
});

it.each(resortIds())('finds %s by its folder, with a valid config and an adapter', async (id) => {
  const { config, adapter } = await loadResort(id);
  expect(config.id).toBe(id);
  expect(adapter.parse).toBeTypeOf('function');
});
