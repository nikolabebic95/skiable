// A run's elevation profile: distance, descent and slope stats plus a chart coloured by how steep each stretch is,
// as on OpenSkiMap.org (thresholds from openskidata-format's SlopeGradingScale.ts, Apache-2.0). Heights come from
// OpenSkiData (data/<id>/profiles.json), sampled every ~25 m along the run line.
import type { ProfilesFile, RunProfile } from '../../scripts/lib/types.ts';
import type { RunConvention } from '../../scripts/lib/types.ts';
import { difficultyColours, RUN_COLOURS } from './mapstyle.ts';

export type SlopeBand = 'easy' | 'intermediate' | 'advanced' | 'expert' | 'freeride' | 'extreme';
/** Ascending by `max` (slope as a fraction, 0.25 = 25%); a stretch takes the first stop it is under. */
export type SlopeScale = { max: number; band: SlopeBand | null }[];

const DOWNHILL: SlopeScale = [
  { max: 0.05, band: null },
  { max: 0.25, band: 'easy' },
  { max: 0.4, band: 'intermediate' },
  { max: 0.8, band: 'advanced' },
  { max: 1.0, band: 'expert' },
  { max: 1.2, band: 'freeride' },
  { max: Infinity, band: 'extreme' },
];
const NORDIC: SlopeScale = [
  { max: 0.1, band: 'easy' },
  { max: 0.15, band: 'intermediate' },
  { max: 0.3, band: 'advanced' },
];

export function slopeScale(uses: readonly string[] | undefined): SlopeScale {
  if (uses?.includes('downhill') || uses?.includes('skitour')) return DOWNHILL;
  if (uses?.includes('nordic')) return NORDIC;
  return [];
}

export function slopeBand(slope: number, scale: SlopeScale): SlopeBand | null {
  return scale.find((s) => s.max > Math.abs(slope))?.band ?? null;
}

/** Horizontal distance (m) of each height from the start of the run. */
export function distances(p: RunProfile): number[] {
  return p.h.map((_, i) => i * p.r);
}

export interface ProfileStats {
  /** Horizontal length, m. */
  length: number;
  /** Length along the slope, m (what OpenSkiMap calls "Distance"). */
  inclined: number;
  descent: number;
  ascent: number;
  top: number;
  bottom: number;
  /** Total height change over horizontal length, as a fraction. */
  avgSlope: number;
  /** Steepest single stretch (~25 m), as a fraction. */
  maxSlope: number;
}

export function profileStats(p: RunProfile): ProfileStats {
  let inclined = 0, descent = 0, ascent = 0, change = 0, maxSlope = 0;
  for (let i = 1; i < p.h.length; i++) {
    const dz = p.h[i] - p.h[i - 1];
    inclined += Math.hypot(p.r, dz);
    if (dz < 0) descent -= dz;
    else ascent += dz;
    change += Math.abs(dz);
    maxSlope = Math.max(maxSlope, Math.abs(dz) / p.r);
  }
  const length = (p.h.length - 1) * p.r;
  return { length, inclined, descent, ascent, top: Math.max(...p.h), bottom: Math.min(...p.h), avgSlope: length ? change / length : 0, maxSlope };
}

/** Consecutive stretches of the same band, as index ranges into the heights. */
export function bandRuns(p: RunProfile, scale: SlopeScale): { from: number; to: number; band: SlopeBand | null }[] {
  const out: { from: number; to: number; band: SlopeBand | null }[] = [];
  for (let i = 1; i < p.h.length; i++) {
    const band = slopeBand((p.h[i] - p.h[i - 1]) / p.r, scale);
    const last = out[out.length - 1];
    if (last && last.band === band) last.to = i;
    else out.push({ from: i - 1, to: i, band });
  }
  return out;
}

/** Height and slope (fraction, positive = downhill) at `metres` along the run. */
export function sampleAt(p: RunProfile, metres: number): { height: number; slope: number } {
  const n = p.h.length - 1;
  const x = Math.min(Math.max(metres / p.r, 0), n);
  const i = Math.min(Math.floor(x), n - 1);
  const t = x - i;
  return { height: p.h[i] + (p.h[i + 1] - p.h[i]) * t, slope: (p.h[i] - p.h[i + 1]) / p.r };
}

const R = 6371008.8;
function metresBetween(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * The point `fraction` (0..1) of the way along a line. Goes by fraction rather than metres because the line in
 * runs.geojson is rounded, so its length differs slightly from the profile's.
 */
export function pointAlong(coords: [number, number][], fraction: number): [number, number] {
  const seg = coords.slice(1).map((c, i) => metresBetween(coords[i], c));
  let left = Math.min(Math.max(fraction, 0), 1) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] && seg[i] > 0) {
      const t = left / seg[i];
      return [coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t];
    }
    left -= seg[i];
  }
  return coords[coords.length - 1];
}

// ---------------------------------------------------------------- loading

const loaded = new Map<string, Promise<ProfilesFile>>();

/** A resort's profiles, fetched once. A missing file (extracted before profiles existed) means none; other failures are retried next time. */
export function loadProfiles(url: string): Promise<ProfilesFile> {
  let p = loaded.get(url);
  if (!p) {
    p = fetch(url).then((res) => {
      if (res.status === 404) return {};
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      return res.json() as Promise<ProfilesFile>;
    });
    p.catch(() => loaded.delete(url));
    loaded.set(url, p);
  }
  return p;
}

// ---------------------------------------------------------------- rendering

export const FLAT_COLOUR = 'hsl(0, 0%, 78%)';

export function bandColour(band: SlopeBand | null, convention: RunConvention): string {
  return band ? (difficultyColours(convention)[band] ?? RUN_COLOURS.grey) : FLAT_COLOUR;
}

const pct = (s: number) => `${Math.round(s * 100)}%`;
const deg = (s: number) => `${Math.round((Math.atan(Math.abs(s)) * 180) / Math.PI)}°`;
export const slopeText = (s: number) => `${deg(s)} (${pct(s)})`;
const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);

function niceStep(range: number, maxTicks: number, steps: number[]): number {
  return steps.find((s) => range / s <= maxTicks) ?? steps[steps.length - 1];
}

const SVG = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface ProfileViewOptions {
  convention: RunConvention;
  uses: readonly string[] | undefined;
  /** Called while a finger/pointer scrubs the chart, with the fraction (0..1) along the run; undefined when it leaves. */
  onScrub?: (fraction: number | undefined) => void;
}

/** Stats line, chart and a key for the colours that appear in it. */
export function renderProfile(p: RunProfile, opts: ProfileViewOptions): HTMLElement {
  const stats = profileStats(p);
  const scale = slopeScale(opts.uses);
  const runs = bandRuns(p, scale);
  const xs = distances(p);

  const W = 340, H = 150, L = 40, Rt = 10, T = 8, B = 20;
  const pw = W - L - Rt, ph = H - T - B;
  const yStep = niceStep(stats.top - stats.bottom, 4, [10, 20, 25, 50, 100, 200, 250, 500, 1000]);
  const yMin = Math.floor(stats.bottom / yStep) * yStep;
  const yMax = Math.max(Math.ceil(stats.top / yStep) * yStep, yMin + yStep);
  const X = (m: number) => L + (stats.length ? (m / stats.length) * pw : 0);
  const Y = (h: number) => T + ph - ((h - yMin) / (yMax - yMin)) * ph;

  const chart = svg('svg', { class: 'profile-chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Elevation profile: ${Math.round(stats.top)} m to ${Math.round(stats.bottom)} m over ${km(stats.length)}` });
  for (let v = yMin; v <= yMax + 1e-6; v += yStep) {
    chart.append(svg('line', { x1: L, x2: W - Rt, y1: Y(v), y2: Y(v), class: 'grid' }), svg('text', { x: L - 4, y: Y(v) + 4, 'text-anchor': 'end' }, `${v} m`));
  }
  const xStep = niceStep(stats.length, 4, [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000]);
  for (let m = 0; m <= stats.length - xStep * 0.4; m += xStep) {
    chart.append(svg('text', { x: X(m), y: H - 5, 'text-anchor': m ? 'middle' : 'start' }, m >= 1000 || xStep >= 1000 ? `${m / 1000} km` : `${m} m`));
  }
  chart.append(svg('text', { x: X(stats.length), y: H - 5, 'text-anchor': 'end' }, km(stats.length)));
  for (const r of runs) {
    const pts = [`${X(xs[r.from])},${Y(yMin)}`];
    for (let i = r.from; i <= r.to; i++) pts.push(`${X(xs[i])},${Y(p.h[i])}`);
    pts.push(`${X(xs[r.to])},${Y(yMin)}`);
    chart.append(svg('polygon', { points: pts.join(' '), fill: bandColour(r.band, opts.convention) }));
  }
  chart.append(svg('polyline', { points: p.h.map((h, i) => `${X(xs[i])},${Y(h)}`).join(' '), class: 'outline' }));

  const cursor = svg('g', { class: 'cursor', visibility: 'hidden' });
  const cLine = svg('line', { y1: T, y2: T + ph });
  const cDot = svg('circle', { r: 4 });
  const cLabel = svg('text', { y: T + 12 });
  cursor.append(cLine, cDot, cLabel);
  chart.append(cursor);

  const scrubTo = (clientX: number) => {
    const box = chart.getBoundingClientRect();
    const fraction = Math.min(Math.max(((clientX - box.left) / box.width) * W - L, 0) / pw, 1);
    const m = fraction * stats.length;
    const s = sampleAt(p, m);
    const x = X(m);
    cLine.setAttribute('x1', String(x));
    cLine.setAttribute('x2', String(x));
    cDot.setAttribute('cx', String(x));
    cDot.setAttribute('cy', String(Y(s.height)));
    cLabel.textContent = `${Math.round(s.height)} m · ${slopeText(s.slope)}`;
    const right = x > L + pw / 2;
    cLabel.setAttribute('x', String(right ? x - 6 : x + 6));
    cLabel.setAttribute('text-anchor', right ? 'end' : 'start');
    cursor.setAttribute('visibility', 'visible');
    opts.onScrub?.(fraction);
  };
  chart.addEventListener('pointerdown', (e) => {
    chart.setPointerCapture(e.pointerId);
    scrubTo(e.clientX);
  });
  chart.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || chart.hasPointerCapture(e.pointerId)) scrubTo(e.clientX);
  });
  chart.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    cursor.setAttribute('visibility', 'hidden');
    opts.onScrub?.(undefined);
  });

  const used = new Map<string, { colour: string; from: number; to: number }>();
  for (let i = 0; i < scale.length; i++) {
    const band = scale[i].band;
    if (!band || !runs.some((r) => r.band === band)) continue;
    const colour = bandColour(band, opts.convention);
    const from = i ? scale[i - 1].max : 0, to = scale[i].max;
    const cur = used.get(colour);
    if (cur) cur.to = to;
    else used.set(colour, { colour, from, to });
  }
  const key = [...used.values()].map((u) => {
    const range = u.to === Infinity ? `${pct(u.from)}+` : `${Math.round(u.from * 100)}–${pct(u.to)}`;
    const names = scale.filter((s) => s.band && bandColour(s.band, opts.convention) === u.colour && runs.some((r) => r.band === s.band)).map((s) => s.band!);
    const item = document.createElement('span');
    const sw = document.createElement('i');
    sw.style.background = u.colour;
    item.append(sw, `${range}`);
    item.title = names.join(' / ');
    return item;
  });

  const root = document.createElement('div');
  root.className = 'profile';
  const dl = document.createElement('dl');
  dl.className = 'profile-stats';
  const stat = (k: string, v: string) => {
    const d = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    d.append(dt, dd);
    dl.append(d);
  };
  stat('Distance', km(stats.inclined));
  stat('Descent', `${Math.round(stats.descent)} m`);
  if (stats.ascent >= 20) stat('Climb', `${Math.round(stats.ascent)} m`);
  stat('Avg slope', slopeText(stats.avgSlope));
  stat('Max slope', slopeText(stats.maxSlope));
  root.append(dl, chart);
  const foot = document.createElement('p');
  foot.className = 'profile-key muted small';
  if (key.length) foot.append('Steepness: ', ...key);
  foot.append(document.createElement('br'), 'Drag along the chart to see where on the run. Elevation: OpenSkiData.');
  root.append(foot);
  return root;
}
