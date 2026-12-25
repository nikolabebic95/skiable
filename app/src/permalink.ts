// Links that open the map at a given place: `?resort=<id>`, or `?at=<latitude>,<longitude>,<zoom>`.

import type { ResortIndexEntry } from '../../scripts/lib/types.ts';

export type LinkTarget = { resort: ResortIndexEntry } | { center: [number, number]; zoom: number };

/** Web Mercator ends here. */
const MAX_LAT = 85.05;
const MAX_ZOOM = 22;

function parseAt(at: string): LinkTarget | undefined {
  const parts = at.split(',').map((p) => p.trim());
  if (parts.length !== 3 || !parts.every((p) => /^-?\d+(\.\d+)?$/.test(p))) return undefined;
  const [lat, lon, zoom] = parts.map(Number);
  if (Math.abs(lat) > MAX_LAT || Math.abs(lon) > 180 || zoom < 0 || zoom > MAX_ZOOM) return undefined;
  return { center: [lon, lat], zoom };
}

/** Where an address's query points: undefined when it isn't a link to a place, 'broken' when it is but the place makes no sense. */
export function parseLink(search: string, resorts: ResortIndexEntry[]): LinkTarget | 'broken' | undefined {
  const params = new URLSearchParams(search);
  const at = params.get('at');
  if (at !== null) return parseAt(at) ?? 'broken';
  const id = params.get('resort');
  if (id === null) return undefined;
  const resort = resorts.find((r) => r.id === id);
  return resort ? { resort } : 'broken';
}

/** A link to this view. `root` is the app's own address, ending in a slash. Five decimals of a degree are about a metre. */
export function viewLink(root: string, lat: number, lon: number, zoom: number): string {
  const round = (n: number, digits: number) => String(Number(n.toFixed(digits)));
  return `${root}?at=${round(lat, 5)},${round(lon, 5)},${round(Math.max(zoom, 0), 2)}`;
}
