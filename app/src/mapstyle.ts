// Map style: OpenFreeMap's Liberty base map (worldwide, loaded live) + Mapterhorn hillshade/contours +
// OpenSkiMap-like runs and lifts. These are the base-map sources OpenSkiMap.org itself uses.
// Run/lift colours and widths are adapted from OpenSkiMap.org (Apache-2.0, src/components/Legend.tsx).
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { RunConvention } from '../../scripts/lib/types.ts';

/** OpenFreeMap's public instance: free, no key, no request limits (https://openfreemap.org). */
export const BASE_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
/** Mapterhorn's public terrarium DEM tiles (https://mapterhorn.com/data-access/). */
export const TERRAIN_TILES = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
export const TERRAIN_MAXZOOM = 12;

/** Runs and lifts are loaded and drawn from this zoom; below it each resort is a dot. */
export const SKI_MINZOOM = 9;

export const RUN_COLOURS = {
  green: 'hsl(125, 100%, 33%)',
  blue: 'hsl(208, 100%, 33%)',
  red: 'hsl(359, 94%, 53%)',
  black: 'hsl(0, 0%, 0%)',
  orange: 'hsl(34, 100%, 50%)',
  grey: 'hsl(0, 0%, 35%)',
};
export const LIFT_COLOUR = 'hsl(0, 82%, 42%)';
/** Closed lifts and closed-run outlines: grey, drawn thin and faint so closed things recede. */
export const CLOSED_COLOUR = 'hsl(0, 0%, 40%)';
export const CLOSED_OPACITY = 0.35;
/** Unmatched or unknown status: plain light grey, so it never reads as an open (coloured) run or lift. */
export const UNKNOWN_COLOUR = 'hsl(0, 0%, 60%)';
/** Outline of the tapped run or lift: magenta, a colour no run, lift or the GPS dot uses. */
export const SELECTED_COLOUR = 'hsl(300, 100%, 45%)';
/** Resort dots: the app's navy. */
export const RESORT_COLOUR = '#0b3d91';

/** Difficulty -> colour per regional convention (OpenSkiMap's mapping); anything else is RUN_COLOURS.grey. */
export function difficultyColours(convention: RunConvention): Record<string, string> {
  const byDifficulty: Record<string, string> =
    convention === 'europe'
      ? { novice: RUN_COLOURS.green, easy: RUN_COLOURS.blue, intermediate: RUN_COLOURS.red, advanced: RUN_COLOURS.black, expert: RUN_COLOURS.black }
      : convention === 'japan'
        ? { novice: RUN_COLOURS.green, easy: RUN_COLOURS.green, intermediate: RUN_COLOURS.red, advanced: RUN_COLOURS.black, expert: RUN_COLOURS.black }
        : { novice: RUN_COLOURS.green, easy: RUN_COLOURS.green, intermediate: RUN_COLOURS.blue, advanced: RUN_COLOURS.black, expert: RUN_COLOURS.black };
  return { ...byDifficulty, freeride: RUN_COLOURS.orange, extreme: RUN_COLOURS.orange };
}

export function difficultyColour(convention: RunConvention): ExpressionSpecification {
  return ['match', ['get', 'difficulty'], ...Object.entries(difficultyColours(convention)).flat(), RUN_COLOURS.grey] as unknown as ExpressionSpecification;
}

/** Difficulty colour from each feature's own `conv` (see withConvention), so regions can differ on one map. */
export function featureDifficultyColour(): ExpressionSpecification {
  return [
    'match',
    ['get', 'conv'],
    'north_america',
    difficultyColour('north_america'),
    'japan',
    difficultyColour('japan'),
    difficultyColour('europe'),
  ] as unknown as ExpressionSpecification;
}

/** Scale a line width by zoom: half at z12, full at z15, 1.6x at z17. */
const w = (base: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 12, base * 0.5, 15, base, 17, base * 1.6];
const ST = ['get', 'st'] as ExpressionSpecification;
const byStatus = (open: unknown, closed: unknown, unknown: unknown): ExpressionSpecification =>
  ['match', ST, 'open', open, 'closed', closed, unknown] as ExpressionSpecification;
/** Like w(), but with a different base width per status (zoom must stay the outermost expression). */
const wBy = (open: number, closed: number, unknown: number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...[[12, 0.5], [15, 1], [17, 1.6]].flatMap(([z, k]) => [z, byStatus(open * k, closed * k, unknown * k)])] as unknown as ExpressionSpecification;

const isLine: ExpressionSpecification = ['==', ['geometry-type'], 'LineString'];
const isArea: ExpressionSpecification = ['==', ['geometry-type'], 'Polygon'];
const NORTH_AMERICAN: ExpressionSpecification = ['==', ['get', 'conv'], 'north_america'];
/**
 * Dashed: freeride everywhere; elsewhere than in North America also ungroomed and gladed runs. There most black
 * runs are ungroomed yet marked, patrolled runs like any other, so dashes would wrongly set them apart.
 */
export const dashedRun: ExpressionSpecification = [
  'any',
  ['==', ['get', 'difficulty'], 'freeride'],
  ['all', ['!', NORTH_AMERICAN], ['any', ['in', ['get', 'grooming'], ['literal', ['backcountry', 'no']]], ['==', ['get', 'gladed'], true]]],
];
/** Expert runs are double black diamonds in North America; elsewhere they're marked like any other black run. */
export const doubleBlackRun: ExpressionSpecification = ['all', NORTH_AMERICAN, ['==', ['get', 'difficulty'], 'expert']];
/** Downhill-ish runs only: no nordic trails, hiking or sled routes on the ski map. */
const skiRun: ExpressionSpecification = [
  'any',
  ['in', 'downhill', ['get', 'uses']],
  ['in', 'skitour', ['get', 'uses']],
  ['in', 'snow_park', ['get', 'uses']],
  ['in', 'playground', ['get', 'uses']],
  ['in', 'connection', ['get', 'uses']],
];

/** Run icons are named by one of these prefixes + their colour, and drawn on demand (see runIcon). */
const RUN_ARROW_PREFIX = 'run-arrow:';
const DOUBLE_BLACK_PREFIX = 'double-black:';
const ICON_PIXEL_RATIO = 2;

function iconCanvas(wd: number, ht: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = wd * ICON_PIXEL_RATIO;
  canvas.height = ht * ICON_PIXEL_RATIO;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(ICON_PIXEL_RATIO, ICON_PIXEL_RATIO);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return { canvas, ctx };
}

/**
 * A chevron in `colour` with a white outline, pointing along +x (the line's direction once placed on it), so it
 * shows up on top of a run line of the same colour.
 */
export function runArrow(colour: string): HTMLCanvasElement {
  const { canvas, ctx } = iconCanvas(12, 14);
  ctx.beginPath();
  ctx.moveTo(4, 2.5);
  ctx.lineTo(8.5, 7);
  ctx.lineTo(4, 11.5);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  return canvas;
}

/** Two diamonds side by side in `colour` with a white outline: North America's double black diamond. */
export function doubleBlack(colour: string): HTMLCanvasElement {
  const { canvas, ctx } = iconCanvas(26, 16);
  ctx.beginPath();
  for (const x of [7.5, 18.5]) {
    ctx.moveTo(x, 2.5);
    ctx.lineTo(x + 5, 8);
    ctx.lineTo(x, 13.5);
    ctx.lineTo(x - 5, 8);
    ctx.closePath();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.fill();
  return canvas;
}

/** The image for a run icon id used by skiLayers(); undefined for any other id. */
export function runIcon(id: string): { image: ImageData; pixelRatio: number } | undefined {
  const canvas = id.startsWith(RUN_ARROW_PREFIX)
    ? runArrow(id.slice(RUN_ARROW_PREFIX.length))
    : id.startsWith(DOUBLE_BLACK_PREFIX)
      ? doubleBlack(id.slice(DOUBLE_BLACK_PREFIX.length))
      : undefined;
  return canvas && { image: canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height), pixelRatio: ICON_PIXEL_RATIO };
}

/** Layers that respond to taps, in priority order (lifts over run lines over run areas). */
export const TAP_LAYERS = {
  lifts: ['lift-casing', 'lift-station'],
  runs: ['run-casing'],
  areas: ['run-area'],
};

/** The layers that outline the tapped feature; their filters are swapped by selectedFilters(). */
export const SELECTED_LAYERS = { runs: 'run-selected', lifts: 'lift-selected', stations: 'lift-station-selected' } as const;

/** A feature is picked out by its resort plus its id (ids are only unique within a resort). Stations carry their lift's id as `fid`. */
export function selectedFilters(sel: { resort: string; id: number; lift: boolean } | undefined): Record<keyof typeof SELECTED_LAYERS, ExpressionSpecification> {
  const none: ExpressionSpecification = ['boolean', false];
  const match = (id: ExpressionSpecification): ExpressionSpecification =>
    sel ? ['all', ['==', ['get', 'resort'], sel.resort], ['==', id, sel.id]] : none;
  return {
    runs: sel && !sel.lift ? match(['id']) : none,
    lifts: sel?.lift ? match(['id']) : none,
    stations: sel?.lift ? match(['get', 'fid']) : none,
  };
}

export function skiLayers(): LayerSpecification[] {
  const colour = featureDifficultyColour();
  // The fonts OpenFreeMap serves: Noto Sans Regular, Bold and Italic.
  const fontRegular = ['Noto Sans Regular'];
  const fontMedium = ['Noto Sans Bold'];
  const doubleBlackIcon = ['concat', DOUBLE_BLACK_PREFIX, byStatus(colour, colour, UNKNOWN_COLOUR)];
  return [
    {
      id: 'run-area',
      type: 'fill',
      source: 'runs',
      filter: ['all', isArea, skiRun],
      paint: { 'fill-color': byStatus(colour, colour, UNKNOWN_COLOUR) as never, 'fill-opacity': byStatus(0.22, 0.04, 0.12) as never },
    },
    {
      id: 'run-area-closed',
      type: 'line',
      source: 'runs',
      filter: ['all', isArea, skiRun, ['==', ST, 'closed']],
      paint: { 'line-color': CLOSED_COLOUR, 'line-width': w(1.2), 'line-opacity': CLOSED_OPACITY, 'line-dasharray': [2, 2] },
    },
    {
      // The tapped run: a magenta band wider than the white casing, so it reads as an outline whatever the run's status.
      id: SELECTED_LAYERS.runs,
      type: 'line',
      source: 'runs',
      filter: ['boolean', false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': SELECTED_COLOUR,
        // A hollow ring hugging the white casing (run lines) or the area's edge, so the run's own style, closed or not, shows through.
        'line-width': w(3.5),
        'line-gap-width': ['interpolate', ['linear'], ['zoom'], ...[[12, 0.5], [15, 1], [17, 1.6]].flatMap(([z, k]) => [z, ['match', ['geometry-type'], 'Polygon', 0, 8 * k]])] as never,
      },
    },
    {
      // White halo that makes open runs pop. Closed runs get none (opacity 0) but the layer still takes their taps.
      id: 'run-casing',
      type: 'line',
      source: 'runs',
      filter: ['all', isLine, skiRun],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': w(9) as never, 'line-opacity': byStatus(1, 0, 0.5) as never },
    },
    {
      // Closed runs recede: a thin, faint dashed ghost, so the eye goes to what's open.
      id: 'run-closed',
      type: 'line',
      source: 'runs',
      filter: ['all', isLine, skiRun, ['==', ST, 'closed']],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': colour, 'line-width': w(1.6), 'line-opacity': CLOSED_OPACITY, 'line-dasharray': [2, 2] },
    },
    {
      id: 'run-line',
      type: 'line',
      source: 'runs',
      filter: ['all', isLine, skiRun, ['!', dashedRun], ['!=', ST, 'closed']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': byStatus(colour, colour, UNKNOWN_COLOUR) as never, 'line-width': wBy(3.2, 0, 2.4) as never },
    },
    {
      id: 'run-line-dashed',
      type: 'line',
      source: 'runs',
      filter: ['all', isLine, skiRun, dashedRun, ['!=', ST, 'closed']],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': byStatus(colour, colour, UNKNOWN_COLOUR) as never, 'line-width': wBy(3.2, 0, 2.4) as never, 'line-dasharray': [2, 3] },
    },
    {
      id: SELECTED_LAYERS.lifts,
      type: 'line',
      source: 'lifts',
      filter: ['boolean', false],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': SELECTED_COLOUR, 'line-width': w(3.5), 'line-gap-width': w(7) },
    },
    {
      id: 'lift-casing',
      type: 'line',
      source: 'lifts',
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': w(8), 'line-opacity': byStatus(1, 0, 0.5) as never },
    },
    {
      id: 'lift-closed',
      type: 'line',
      source: 'lifts',
      filter: ['==', ST, 'closed'],
      paint: { 'line-color': CLOSED_COLOUR, 'line-width': w(1.6), 'line-opacity': CLOSED_OPACITY, 'line-dasharray': [2, 2] },
    },
    {
      id: 'lift-line',
      type: 'line',
      source: 'lifts',
      filter: ['!=', ST, 'closed'],
      layout: { 'line-cap': 'round' },
      paint: {
        'line-color': byStatus(LIFT_COLOUR, LIFT_COLOUR, UNKNOWN_COLOUR) as never,
        'line-width': wBy(4, 0, 2.8) as never,
      },
    },
    {
      // A magenta ring behind the tapped lift's two station dots.
      id: SELECTED_LAYERS.stations,
      type: 'circle',
      source: 'lift-stations',
      minzoom: 13,
      filter: ['boolean', false],
      paint: { 'circle-opacity': 0, 'circle-radius': w(7), 'circle-stroke-color': SELECTED_COLOUR, 'circle-stroke-width': w(3.5) },
    },
    {
      id: 'lift-station',
      type: 'circle',
      source: 'lift-stations',
      minzoom: 13,
      paint: {
        'circle-color': byStatus('#C31313', CLOSED_COLOUR, UNKNOWN_COLOUR) as never,
        'circle-opacity': byStatus(1, CLOSED_OPACITY, 1) as never,
        'circle-stroke-opacity': byStatus(1, 0, 1) as never,
        'circle-radius': wBy(4.5, 2.5, 3.5) as never,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
      },
    },
    {
      // Downhill arrows on one-way runs, like OpenSkiMap.org (OSM draws those ways downhill). MapLibre places the
      // topmost symbol layer first, so of the symbols that would overlap, names win, then double diamonds, then arrows.
      id: 'run-arrow',
      type: 'symbol',
      source: 'runs',
      minzoom: 13,
      filter: ['all', isLine, skiRun, ['==', ['get', 'oneway'], true]],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 100,
        'icon-image': ['concat', RUN_ARROW_PREFIX, byStatus(colour, colour, UNKNOWN_COLOUR)] as never,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.8, 17, 1.3],
        'icon-rotation-alignment': 'map',
        'icon-padding': 1,
      },
      paint: { 'icon-opacity': byStatus(1, CLOSED_OPACITY, 1) as never },
    },
    {
      // For the double black runs whose name (which carries the diamonds too) doesn't fit or that have none.
      id: 'run-double-black',
      type: 'symbol',
      source: 'runs',
      minzoom: 13,
      filter: ['all', isLine, skiRun, doubleBlackRun],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 250,
        'icon-image': doubleBlackIcon as never,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.7, 17, 1.1],
        'icon-rotation-alignment': 'viewport',
        'icon-padding': 1,
      },
      paint: { 'icon-opacity': byStatus(1, CLOSED_OPACITY, 1) as never },
    },
    {
      id: 'run-label',
      type: 'symbol',
      source: 'runs',
      minzoom: 13.5,
      filter: ['all', isLine, skiRun],
      layout: {
        'symbol-placement': 'line',
        'text-field': [
          'case',
          ['all', doubleBlackRun, ['has', 'label']],
          ['format', ['image', doubleBlackIcon], {}, ' ', {}, ['get', 'label'], {}],
          ['format', ['coalesce', ['get', 'label'], ''], {}],
        ] as never,
        'text-font': fontMedium,
        'text-size': ['interpolate', ['linear'], ['zoom'], 13.5, 11, 17, 15],
        'symbol-spacing': 300,
        'text-max-angle': 35,
      },
      paint: { 'text-color': colour, 'text-opacity': byStatus(1, 0.4, 0.8) as never, 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
    },
    {
      id: 'lift-label',
      type: 'symbol',
      source: 'lifts',
      minzoom: 13,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'label'], ''],
        'text-font': fontRegular,
        'text-size': ['interpolate', ['linear'], ['zoom'], 13, 11, 17, 15],
        'symbol-spacing': 400,
        'text-max-angle': 30,
      },
      paint: { 'text-color': byStatus(LIFT_COLOUR, CLOSED_COLOUR, 'hsl(0, 0%, 45%)') as never, 'text-opacity': byStatus(1, 0.5, 1) as never, 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
    },
  ];
}

export const RESORT_LAYERS = ['resort-dot', 'resort-label'];

/** A dot and name per resort while zoomed out; tapping one goes there. */
export function resortLayers(): LayerSpecification[] {
  return [
    {
      id: 'resort-dot',
      type: 'circle',
      source: 'resorts',
      maxzoom: SKI_MINZOOM,
      paint: {
        'circle-color': RESORT_COLOUR,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 4, 8, 8],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'resort-label',
      type: 'symbol',
      source: 'resorts',
      minzoom: 5,
      maxzoom: SKI_MINZOOM,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 13,
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
        'text-radial-offset': 0.8,
        'text-justify': 'auto',
      },
      paint: { 'text-color': RESORT_COLOUR, 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
    },
  ];
}

export function positionLayers(): LayerSpecification[] {
  return [
    {
      id: 'me-accuracy',
      type: 'fill',
      source: 'me',
      filter: ['==', ['get', 'part'], 'accuracy'],
      paint: { 'fill-color': '#1a73e8', 'fill-opacity': 0.12, 'fill-outline-color': '#1a73e8' },
    },
    {
      id: 'me-heading',
      type: 'fill',
      source: 'me',
      filter: ['==', ['get', 'part'], 'heading'],
      paint: { 'fill-color': '#1a73e8', 'fill-opacity': 0.35 },
    },
    {
      id: 'me-dot',
      type: 'circle',
      source: 'me',
      filter: ['==', ['get', 'part'], 'dot'],
      paint: { 'circle-radius': 9, 'circle-color': '#1a73e8', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 },
    },
  ];
}

export interface StyleOptions {
  /** maplibre-contour tile URL template, if contours are available. */
  contourTiles?: string;
}

const EMPTY = { type: 'FeatureCollection', features: [] } as const;
const MAPTERHORN_ATTRIBUTION = '© <a href="https://mapterhorn.com">Mapterhorn</a>';

/** Used when the base style can't be loaded (no connection): runs, lifts and position on a plain background. */
export const FALLBACK_BASE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2efe9' } }],
};

function terrainLayers(contourTiles: string | undefined): LayerSpecification[] {
  const layers: LayerSpecification[] = [
    {
      id: 'hillshade',
      type: 'hillshade',
      source: 'terrain',
      paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#4a5560', 'hillshade-highlight-color': '#ffffff' },
    },
  ];
  if (contourTiles) {
    layers.push(
      {
        id: 'contour-line',
        type: 'line',
        source: 'contours',
        'source-layer': 'contours',
        paint: {
          'line-color': 'hsl(30, 30%, 45%)',
          'line-opacity': ['match', ['get', 'level'], 1, 0.45, 0.22],
          'line-width': ['match', ['get', 'level'], 1, 1, 0.6],
        },
      },
      {
        id: 'contour-label',
        type: 'symbol',
        source: 'contours',
        'source-layer': 'contours',
        filter: ['>', ['get', 'level'], 0],
        minzoom: 13,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['concat', ['number-format', ['get', 'ele'], {}], ' m'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10,
        },
        paint: { 'text-color': 'hsl(30, 30%, 35%)', 'text-halo-color': 'rgba(255,255,255,0.8)', 'text-halo-width': 1 },
      },
    );
  }
  return layers;
}

/**
 * Adds terrain, runs, lifts and the position marker to a base style (OpenFreeMap Liberty). Hillshade and
 * contours go above land cover but below water, roads and labels; runs and lifts go above everything
 * except labels.
 */
export function buildStyle(base: StyleSpecification, { contourTiles }: StyleOptions = {}): StyleSpecification {
  const baseLayers = base.layers;
  const below = baseLayers.filter((l) => l.type !== 'symbol');
  const labels = baseLayers.filter((l) => l.type === 'symbol');
  const waterAt = below.findIndex((l) => l.id === 'waterway_tunnel' || l.id === 'water');
  const insertAt = waterAt >= 0 ? waterAt : below.length;
  const ski = skiLayers().map((l) => ({ ...l, minzoom: Math.max(l.minzoom ?? 0, SKI_MINZOOM) }));
  return {
    ...base,
    sources: {
      ...base.sources,
      terrain: { type: 'raster-dem', tiles: [TERRAIN_TILES], tileSize: 512, maxzoom: TERRAIN_MAXZOOM, encoding: 'terrarium', attribution: MAPTERHORN_ATTRIBUTION },
      ...(contourTiles ? { contours: { type: 'vector' as const, tiles: [contourTiles], maxzoom: 15 } } : {}),
      runs: {
        type: 'geojson',
        data: EMPTY as never,
        attribution: 'Runs &amp; lifts: <a href="https://openskidata.org">OpenSkiData</a> / <a href="https://openskimap.org">OpenSkiMap.org</a>, © OpenStreetMap contributors (ODbL), Skimap.org, Who\'s On First',
      },
      lifts: { type: 'geojson', data: EMPTY as never },
      'lift-stations': { type: 'geojson', data: EMPTY as never },
      resorts: { type: 'geojson', data: EMPTY as never },
      me: { type: 'geojson', data: EMPTY as never },
    },
    layers: [
      ...below.slice(0, insertAt),
      ...terrainLayers(contourTiles),
      ...below.slice(insertAt),
      ...ski.filter((l) => l.type !== 'symbol'),
      ...labels,
      ...ski.filter((l) => l.type === 'symbol'),
      ...resortLayers(),
      ...positionLayers(),
    ],
  };
}
