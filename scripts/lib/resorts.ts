import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { RUN_CONVENTIONS, type MatchingOverrides, type ResortConfig, type StatusAdapter } from './types.ts';
import { registry } from '../../resorts/registry.ts';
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

/** Registered resort ids, optionally filtered (e.g. from CLI args). */
export function resortIds(filter?: string[]): string[] {
  const ids = Object.keys(registry);
  for (const dir of readdirSync(RESORTS_DIR, { withFileTypes: true })) {
    if (dir.isDirectory() && !dir.name.startsWith('_') && !(dir.name in registry)) {
      console.warn(`resorts/${dir.name} exists but is not registered in resorts/registry.ts`);
    }
  }
  const unknown = (filter ?? []).filter((f) => !ids.includes(f));
  if (unknown.length) throw new Error(`Unknown resort(s): ${unknown.join(', ')}`);
  return filter && filter.length ? ids.filter((id) => filter.includes(id)) : ids;
}

export async function loadResort(id: string): Promise<LoadedResort> {
  const load = registry[id];
  if (!load) throw new Error(`Unknown resort ${id}`);
  const adapter = (await load()).default;
  return { config: loadResortConfig(id), adapter, overrides: loadOverrides(id) };
}

/** CLI resort filter: positional args that are not flags. */
export function cliResorts(): string[] {
  return process.argv.slice(2).filter((a) => !a.startsWith('-'));
}
