import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { RUN_CONVENTIONS, type MatchingOverrides, type ResortConfig, type StatusAdapter } from './types.ts';
import { validateHoursConfig } from './hours.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RESORTS_DIR = join(ROOT, 'resorts');
export const PUBLIC_DIR = join(ROOT, 'app', 'public');
export const CACHE_DIR = join(ROOT, '.cache');
export const RUNS_DIR = join(ROOT, '.runs');

export function loadResortConfig(id: string): ResortConfig {
  const file = join(RESORTS_DIR, id, 'resort.yaml');
  const cfg = parseYaml(readFileSync(file, 'utf8')) as ResortConfig;
  if (cfg.id !== id) throw new Error(`${file}: id "${cfg.id}" does not match folder "${id}"`);
  cfg.matching_last_verified = String(cfg.matching_last_verified);
  if (!cfg.timezone) throw new Error(`${file}: needs a timezone (IANA, e.g. Europe/Vienna)`);
  validateRunConvention(cfg.run_convention, file);
  if (cfg.hours) validateHoursConfig(cfg.hours, file);
  return cfg;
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
