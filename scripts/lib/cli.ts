import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** True when the module with this import.meta.url is the script being run. */
export function isMain(metaUrl: string): boolean {
  return !!process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === metaUrl;
}
