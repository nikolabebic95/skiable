import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { RUN_CONVENTIONS, type MatchingOverrides, type ResortConfig, type StatusAdapter } from './types.ts';
import { validateHoursConfig } from './hours.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RESORTS_DIR = join(ROOT, 'resorts');
export const PUBLIC_DIR = join(ROOT, 'app', 'public');
/** The main checkout when running in a git worktree, otherwise undefined. */
export const MAIN_CHECKOUT = mainCheckout(ROOT);
/** Worktrees share the main checkout's cache: the OpenSkiData download is about 1 GB. */
export const CACHE_DIR = join(MAIN_CHECKOUT ?? ROOT, '.cache');
export const RUNS_DIR = join(ROOT, '.runs');

/** In a worktree, .git is a file: "gitdir: <main checkout>/.git/worktrees/<name>". */
export function mainCheckout(root: string): string | undefined {
  const git = join(root, '.git');
  if (!statSync(git, { throwIfNoEntry: false })?.isFile()) return undefined;
  const main = /^gitdir: (.+)[\\/]\.git[\\/]worktrees[\\/][^\\/]+$/.exec(readFileSync(git, 'utf8').trim())?.[1];
  return main && resolve(root, main);
}

export function loadResortConfig(id: string): ResortConfig {
  const file = join(RESORTS_DIR, id, 'resort.yaml');
  const cfg = parseYaml(readFileSync(file, 'utf8')) as ResortConfig;
  if (cfg.id !== id) throw new Error(`${file}: id "${cfg.id}" does not match folder "${id}"`);
  cfg.matching_last_verified = String(cfg.matching_last_verified);
  if (!cfg.timezone) throw new Error(`${file}: needs a timezone (IANA, e.g. Europe/Vienna)`);
  validateSearchNames(cfg.search_names, file);
  validateRunConvention(cfg.run_convention, file);
  if (cfg.evening !== undefined && cfg.evening !== 'live') throw new Error(`${file}: evening "${cfg.evening}" must be live (or left out)`);
  if (cfg.hours) validateHoursConfig(cfg.hours, file);
  return cfg;
}

export function validateSearchNames(value: unknown, file: string): void {
  if (value === undefined) return;
  // YAML reads an unquoted number or yes/no as something other than text.
  if (!Array.isArray(value) || !value.length || value.some((n) => typeof n !== 'string' || !n.trim())) throw new Error(`${file}: search_names must be a list of names (or left out)`);
}

export function validateRunConvention(value: unknown, file: string): void {
  if (value === undefined || RUN_CONVENTIONS.some((c) => c === value)) return;
  throw new Error(`${file}: run_convention "${value}" must be one of ${RUN_CONVENTIONS.join(', ')} (or left out)`);
}

export function loadOverrides(id: string): MatchingOverrides {
  const file = join(RESORTS_DIR, id, 'matching.yaml');
  if (!existsSync(file)) return {};
  return (parseYaml(readFileSync(file, 'utf8')) as MatchingOverrides | null) ?? {};
}

export interface LoadedResort {
  config: ResortConfig;
  adapter: StatusAdapter;
  overrides: MatchingOverrides;
}

/** Every folder in resorts/ with a resort.yaml, optionally filtered (e.g. from CLI args). */
export function resortIds(filter?: string[]): string[] {
  const ids = readdirSync(RESORTS_DIR)
    .filter((name) => existsSync(join(RESORTS_DIR, name, 'resort.yaml')))
    .sort();
  const unknown = (filter ?? []).filter((f) => !ids.includes(f));
  if (unknown.length) throw new Error(`Unknown resort(s): ${unknown.join(', ')}`);
  return filter && filter.length ? ids.filter((id) => filter.includes(id)) : ids;
}

export async function loadResort(id: string): Promise<LoadedResort> {
  // Imported per resort, so that one broken adapter module only fails its own resort.
  const { default: adapter } = (await import(`../../resorts/${id}/adapter.ts`)) as { default: StatusAdapter };
  return { config: loadResortConfig(id), adapter, overrides: loadOverrides(id) };
}

/** CLI resort filter: positional args that are not flags. */
export function cliResorts(): string[] {
  return process.argv.slice(2).filter((a) => !a.startsWith('-'));
}
