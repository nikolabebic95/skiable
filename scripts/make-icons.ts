// Generates the app icons (PNG) without image dependencies: a white peak with a red lift line on a
// deep-blue tile. Output is committed under app/public/icons. Usage: npx tsx scripts/make-icons.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { PUBLIC_DIR } from './lib/resorts.ts';

type RGBA = [number, number, number, number];
type Pt = [number, number];

const BG: RGBA = [11, 61, 145, 255];
const SNOW: RGBA = [255, 255, 255, 255];
const ROCK: RGBA = [160, 190, 230, 255];
const LIFT: RGBA = [214, 18, 18, 255];

function inPoly(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment(x: number, y: number, [ax, ay]: Pt, [bx, by]: Pt): number {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
}

/** Colour at unit coordinates (0..1); `pad` shrinks the artwork for maskable icons. */
function shade(u: number, v: number, pad: number, rounded: boolean): RGBA {
  if (rounded) {
    const r = 0.22, cx = Math.min(Math.max(u, r), 1 - r), cy = Math.min(Math.max(v, r), 1 - r);
    if (Math.hypot(u - cx, v - cy) > r) return [0, 0, 0, 0];
  }
  const x = (u - pad) / (1 - 2 * pad), y = (v - pad) / (1 - 2 * pad);
  const back: Pt[] = [[0.02, 0.86], [0.3, 0.42], [0.46, 0.6], [0.66, 0.24], [0.98, 0.86]];
  const snow: Pt[] = [[0.66, 0.24], [0.77, 0.42], [0.7, 0.4], [0.64, 0.46], [0.58, 0.39], [0.54, 0.42]];
  if (distToSegment(x, y, [0.12, 0.8], [0.62, 0.3]) < 0.028) return LIFT;
  for (const p of [[0.12, 0.8], [0.62, 0.3]] as Pt[]) if (Math.hypot(x - p[0], y - p[1]) < 0.05) return LIFT;
  if (inPoly(x, y, snow)) return SNOW;
  if (inPoly(x, y, back)) return y > 0.6 ? SNOW : ROCK;
  return BG;
}

function render(size: number, pad: number, rounded: boolean): Buffer {
  const ss = 4;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const c = shade((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size, pad, rounded);
          for (let k = 0; k < 3; k++) acc[k] += c[k] * c[3];
          acc[3] += c[3];
        }
      const o = py * (size * 4 + 1) + 1 + px * 4;
      for (let k = 0; k < 3; k++) raw[o + k] = acc[3] ? Math.round(acc[k] / acc[3]) : 0;
      raw[o + 3] = Math.round(acc[3] / (ss * ss));
    }
  }
  return png(size, raw);
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size: number, raw: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const dir = join(PUBLIC_DIR, 'icons');
mkdirSync(dir, { recursive: true });
const icons: [string, number, number, boolean][] = [
  ['icon-192.png', 192, 0.08, true],
  ['icon-512.png', 512, 0.08, true],
  ['icon-maskable-512.png', 512, 0.18, false], // full-bleed, artwork inside the 80% safe zone
  ['apple-touch-icon.png', 180, 0.1, false], // iOS rounds corners itself and dislikes transparency
  ['favicon-32.png', 32, 0.04, true],
];
for (const [name, size, pad, rounded] of icons) writeFileSync(join(dir, name), render(size, pad, rounded));
console.log(`Icons written to ${dir}`);
