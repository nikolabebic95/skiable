type Pos = number[];

export function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/** Drops elevation and rounds to ~10 cm to keep extracts small. */
export function stripCoords(c: any): any {
  if (typeof c[0] === 'number') return [round6(c[0]), round6(c[1])];
  return c.map(stripCoords);
}

export function* positions(c: any): Generator<Pos> {
  if (typeof c[0] === 'number') yield c as Pos;
  else for (const x of c) yield* positions(x);
}

export type BBox = [number, number, number, number];

export function intersectsBBox(coords: unknown, b: BBox): boolean {
  for (const [x, y] of positions(coords)) {
    if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return true;
  }
  return false;
}

export function boundsOf(coords: unknown): BBox {
  const b: BBox = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of positions(coords)) {
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], y);
  }
  return b;
}

export function expandBBox(b: BBox, deg: number): BBox {
  return [b[0] - deg, b[1] - deg, b[2] + deg, b[3] + deg];
}

/** The lines of a geometry; none for an area. */
export function lines(g: { type: string; coordinates: unknown }): [number, number][][] {
  if (g.type === 'LineString') return [g.coordinates as [number, number][]];
  return g.type === 'MultiLineString' ? (g.coordinates as [number, number][][]) : [];
}

/** Haversine distance in metres. */
export function distanceM(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLon = (b[0] - a[0]) * toRad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
