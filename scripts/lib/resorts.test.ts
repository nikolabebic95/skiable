import { expect, it } from 'vitest';
import { validateRunConvention } from './resorts.ts';

it('rejects a misspelt run_convention, which would silently colour a resort as if it were in Europe', () => {
  expect(() => validateRunConvention('north-america', 'resort.yaml')).toThrow(/run_convention "north-america"/);
  expect(() => validateRunConvention('japan', 'resort.yaml')).not.toThrow();
  expect(() => validateRunConvention(undefined, 'resort.yaml')).not.toThrow();
});
