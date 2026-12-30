import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { loadResort, mainCheckout, resortIds, validateRunConvention, validateSearchNames } from './resorts.ts';

it('rejects a misspelt run_convention, which would silently colour a resort as if it were in Europe', () => {
  expect(() => validateRunConvention('north-america', 'resort.yaml')).toThrow(/run_convention "north-america"/);
  expect(() => validateRunConvention('japan', 'resort.yaml')).not.toThrow();
  expect(() => validateRunConvention(undefined, 'resort.yaml')).not.toThrow();
});

it('rejects search_names that YAML did not read as a list of names, which would break the search in the app', () => {
  expect(() => validateSearchNames('Courchevel', 'resort.yaml')).toThrow(/search_names/);
  expect(() => validateSearchNames(['Hakuba', 47], 'resort.yaml')).toThrow(/search_names/);
  expect(() => validateSearchNames(['Courchevel'], 'resort.yaml')).not.toThrow();
  expect(() => validateSearchNames(undefined, 'resort.yaml')).not.toThrow();
});

it('finds the main checkout from a worktree, whose map download it shares', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skiable-'));
  try {
    mkdirSync(join(dir, 'main', '.git'), { recursive: true });
    mkdirSync(join(dir, 'tree'));
    writeFileSync(join(dir, 'tree', '.git'), `gitdir: ${join(dir, 'main')}/.git/worktrees/tree\n`);
    expect(mainCheckout(join(dir, 'tree'))).toBe(join(dir, 'main'));
    expect(mainCheckout(join(dir, 'main'))).toBeUndefined();
  } finally {
    rmSync(dir, { recursive: true });
  }
});

it.each(resortIds())('finds %s by its folder, with a valid config and an adapter', async (id) => {
  const { config, adapter } = await loadResort(id);
  expect(config.id).toBe(id);
  expect(adapter.parse).toBeTypeOf('function');
});
