import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import mlcontour from 'maplibre-contour';
import type { StyleSpecification } from 'maplibre-gl';
import type { ResortIndexEntry, RunConvention } from '../../scripts/lib/types.ts';
import './styles.css';
import { BASE_STYLE_URL, buildStyle, FALLBACK_BASE, runIcon, RESORT_LAYERS, SELECTED_LAYERS, selectedFilters, SKI_MINZOOM, TAP_LAYERS, TERRAIN_MAXZOOM, TERRAIN_TILES } from './mapstyle.ts';
import {
  ago,
  annotate,
  duration,
  featureHours,
  freshness,
  hoursText,
  hoursUsable,
  itemsForFeature,
  featureStatus,
  effectiveHours,
  localClock,
  mergeResorts,
  openChipText,
  resortClosing,
  resortsInView,
  type ResortStatus,
  type SkiCollection,
} from './status-core.ts';
import { cachedStatus, loadStatus, statusDue } from './status.ts';
import { currentFix, distanceKm, enableCompass, fixGeoJSON, needsCompassPermission, onFix, startGps, type Fix } from './gps.ts';
import { closeSheet, el, onSheetClose, openPeekSheet, openSheet, setBanners, sheetOpen, toast, type BannerLevel } from './ui.ts';
import { loadProfiles, pointAlong, renderProfile } from './profile.ts';
import { showDebug } from './debug.ts';
import { showLegend } from './legend.ts';
import { conventionsOf, difficultyName, withConvention } from './difficulty.ts';
import { resortMetrics, type Metrics } from './metrics.ts';
import { anyKnown, metricsTable, summaryLines } from './resort-view.ts';
import { addressUpdater, parseLink, viewLink, type LinkTarget } from './permalink.ts';

maplibregl.setWorkerUrl(workerUrl);

const ROOT = new URL('./', document.baseURI).href;
const LS_RESORT = 'skiable.resort';
const LS_IOS_HINT = 'skiable.iosHintShown';

const state = {
  resorts: [] as ResortIndexEntry[],
  /** The resort in view (drives the header, the status pill and banners); undefined when zoomed out or elsewhere. */
  resort: undefined as ResortIndexEntry | undefined,
  /** Map data and statuses of the resorts loaded so far: those that have been in view since launch. */
  data: {} as Record<string, { runs: SkiCollection; lifts: SkiCollection }>,
  statuses: {} as Record<string, ResortStatus | undefined>,
  /** The loaded resorts' runs and lifts merged, as drawn. */
  runs: undefined as SkiCollection | undefined,
  lifts: undefined as SkiCollection | undefined,
  offline: !navigator.onLine,
  follow: false,
  autoPicked: false,
  /** The app was opened with a link to a place that doesn't exist; true until the message is dismissed. */
  brokenLink: false,
};
/** Resorts whose map data couldn't be loaded; tried again while they're in view. */
const failedData = new Set<string>();
const loadingData = new Set<string>();
const loadingStatus = new Set<string>();
/** When each resort was last asked for, so moving the map doesn't hammer one that keeps failing. */
const lastTried = new Map<string, number>();
const RETRY_AFTER_MS = 30_000;
/** Where the very first launch opens, until GPS says otherwise. */
const FIRST_RESORT = 'schmitten';

// ---------------------------------------------------------------- map

const map = new maplibregl.Map({
  container: 'map',
  style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f2efe9' } }] },
  center: [12.75, 47.3],
  zoom: 11,
  attributionControl: false,
  pitchWithRotate: false,
  dragRotate: false,
  maxPitch: 0,
});
map.touchZoomRotate.disableRotation();
map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
// Start collapsed to an (i) button; on a phone the expanded credits cover the bottom of the map. MapLibre only
// switches to compact mode once the attribution is non-empty, so this runs after the first resort has loaded.
let attribCollapsed = false;
function collapseAttribution(): void {
  if (attribCollapsed) return;
  map.once('idle', () => {
    attribCollapsed = true;
    document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  });
}
map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 90 }), 'bottom-left');
map.setMissingStyleImageResolver((id) => {
  const icon = runIcon(id);
  if (icon) map.addImage(id, icon.image, { pixelRatio: icon.pixelRatio });
});
// Expose for tests and debugging in the browser console.
(window as unknown as { skiable: unknown }).skiable = { map, state };

let contourTiles: string | undefined;
function contourTilesUrl(): string {
  if (!contourTiles) {
    const dem = new mlcontour.DemSource({ url: TERRAIN_TILES, encoding: 'terrarium', maxzoom: TERRAIN_MAXZOOM, worker: false });
    dem.setupMaplibre(maplibregl);
    contourTiles = dem.contourProtocolUrl({
      thresholds: { 11: [200, 1000], 12: [100, 500], 13: [50, 250], 14: [20, 100], 15: [10, 50] },
      elevationKey: 'ele',
      levelKey: 'level',
      contourLayer: 'contours',
    });
  }
  return contourTiles;
}

/** OpenFreeMap's base style, fetched once per launch. A failed fetch is retried when the connection comes back. */
let baseStyle: Promise<StyleSpecification> | undefined;
async function loadBaseStyle(): Promise<StyleSpecification> {
  baseStyle ??= fetch(BASE_STYLE_URL).then((res) => {
    if (!res.ok) throw new Error(`${BASE_STYLE_URL}: HTTP ${res.status}`);
    return res.json() as Promise<StyleSpecification>;
  });
  try {
    return await baseStyle;
  } catch {
    baseStyle = undefined;
    toast('Couldn’t load the background map — check your connection');
    return FALLBACK_BASE;
  }
}

function labelled(fc: SkiCollection): SkiCollection {
  return {
    type: 'FeatureCollection',
    features: fc.features.map((f) => {
      const { name, ref } = f.properties;
      const label = name && ref && !name.includes(ref) ? `${ref} ${name}` : (name ?? ref);
      return { ...f, properties: { ...f.properties, label } };
    }),
  };
}

/** Station dots at both ends of each lift, carrying the lift's properties and its id as `fid` (so they're tappable and highlightable). */
function stations(fc: SkiCollection): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const f of fc.features) {
    if (f.geometry.type !== 'LineString') continue;
    const coords = f.geometry.coordinates as [number, number][];
    for (const c of [coords[0], coords[coords.length - 1]]) {
      features.push({ type: 'Feature', properties: { ...f.properties, fid: f.id }, geometry: { type: 'Point', coordinates: c } });
    }
  }
  return { type: 'FeatureCollection', features };
}

function source(id: string): maplibregl.GeoJSONSource | undefined {
  return map.getSource(id) as maplibregl.GeoJSONSource | undefined;
}

function drawSki(): void {
  metricsCache.clear();
  // Not map.isStyleLoaded(): that stays false while any tile source is still loading.
  const loaded = state.resorts.filter((r) => state.data[r.id]);
  if (!loaded.length) return;
  const merged = (kind: 'runs' | 'lifts') =>
    mergeResorts(
      loaded.map((r) => ({ resort: r.id, fc: annotate(state.data[r.id][kind], state.statuses[r.id]) })),
    );
  state.runs = merged('runs');
  state.lifts = merged('lifts');
  source('runs')?.setData(state.runs as GeoJSON.FeatureCollection);
  source('lifts')?.setData(state.lifts as GeoJSON.FeatureCollection);
  source('lift-stations')?.setData(stations(state.lifts));
  reselect();
}

/** One dot per resort, for when the map is zoomed out too far for runs and lifts. */
function drawResorts(): void {
  source('resorts')?.setData({
    type: 'FeatureCollection',
    features: state.resorts.map((r) => ({ type: 'Feature', properties: { id: r.id, name: r.name }, geometry: { type: 'Point', coordinates: r.center } })),
  });
}

function drawMe(fix: Fix | undefined): void {
  source('me')?.setData(fixGeoJSON(fix));
}

async function fetchJSON<T>(path: string): Promise<T> {
  const res = await fetch(new URL(path, ROOT).href);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

let usingFallback = false;
async function applyStyle(): Promise<void> {
  const base = await loadBaseStyle();
  usingFallback = base === FALLBACK_BASE;
  map.setStyle(buildStyle(base, { contourTiles: usingFallback ? undefined : contourTilesUrl() }), { diff: false });
  map.once('style.load', () => {
    drawResorts();
    drawSki();
    drawMe(currentFix());
    collapseAttribution();
  });
}

/** The runs and lifts of any of these resorts that aren't loaded yet, each drawn as it arrives. */
async function loadData(resorts: ResortIndexEntry[]): Promise<void> {
  await Promise.all(
    resorts
      .filter((r) => !state.data[r.id] && !loadingData.has(r.id))
      .map(async (r) => {
        loadingData.add(r.id);
        try {
          const [runs, lifts] = await Promise.all([
            fetchJSON<SkiCollection>(`data/${r.id}/runs.geojson`),
            fetchJSON<SkiCollection>(`data/${r.id}/lifts.geojson`),
          ]);
          state.data[r.id] = { runs: withConvention(labelled(runs), r.run_convention), lifts: labelled(lifts) };
          failedData.delete(r.id);
          drawSki();
        } catch {
          failedData.add(r.id);
        } finally {
          loadingData.delete(r.id);
          renderStatusUI();
        }
      }),
  );
}

// ---------------------------------------------------------------- resort in view

/** A resort counts as in view when the map centre is inside it or within this distance of its centre. */
const FOCUS_RADIUS_KM = 25;

function inside(r: ResortIndexEntry, lon: number, lat: number, marginDeg = 0.05): boolean {
  const [w, s, e, n] = r.bbox;
  return lon >= w - marginDeg && lon <= e + marginDeg && lat >= s - marginDeg && lat <= n + marginDeg;
}

/** The resort at a point: inside its area (the nearest centre wins where neighbours overlap) or close to it. */
function resortAt(lon: number, lat: number, radiusKm: number): ResortIndexEntry | undefined {
  return state.resorts
    .map((r) => ({ r, km: distanceKm([lon, lat], r.center), in: inside(r, lon, lat) }))
    .filter((x) => x.in || x.km <= radiusKm)
    .sort((a, b) => Number(b.in) - Number(a.in) || a.km - b.km)[0]?.r;
}

/** The resorts to have loaded: every one on screen (or just off it), plus the one the header describes. */
function neededResorts(): ResortIndexEntry[] {
  if (map.getZoom() < SKI_MINZOOM) return [];
  const b = map.getBounds();
  const inView = resortsInView(state.resorts, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  return state.resort && !inView.includes(state.resort) ? [...inView, state.resort] : inView;
}

/** Loads the map data and status of resorts that lack them or have an old status. */
async function loadResorts(resorts: ResortIndexEntry[], retryNow = false): Promise<void> {
  for (const r of resorts) {
    if (!(r.id in state.statuses)) state.statuses[r.id] = cachedStatus(r.id);
  }
  const now = Date.now();
  const due = resorts.filter(
    (r) => (!state.data[r.id] || statusDue(r.id, state.statuses[r.id])) && (retryNow || now - (lastTried.get(r.id) ?? 0) > RETRY_AFTER_MS),
  );
  for (const r of due) lastTried.set(r.id, now);
  await Promise.all([loadData(due), refreshStatus(due, false)]);
}

/** True while the map jumps to where a link points: the resort there isn't one the person chose, so it isn't remembered. */
let openingLink = false;

function updateView(): void {
  const c = map.getCenter();
  const r = map.getZoom() >= SKI_MINZOOM ? resortAt(c.lng, c.lat, FOCUS_RADIUS_KM) : undefined;
  if (r && r.id !== state.resort?.id && !openingLink) localStorage.setItem(LS_RESORT, r.id);
  state.resort = r;
  const name = document.getElementById('resort-name')!;
  if (name.textContent !== (r?.name ?? 'All resorts')) name.textContent = r?.name ?? 'All resorts';
  void loadResorts(neededResorts());
  renderStatusUI();
}
map.on('moveend', updateView);

/** While you're still zooming in, loads the resorts one zoom level closer would show, so they're there sooner. */
let lastPreload = 0;
map.on('zoom', (e) => {
  // Only your own zooming: a flight to a resort already loads the one it's going to.
  if (!(e as { originalEvent?: Event }).originalEvent || map.getZoom() < SKI_MINZOOM - 1 || Date.now() - lastPreload < 100) return;
  lastPreload = Date.now();
  const b = map.getBounds();
  const { lng, lat } = b.getCenter();
  const dx = (b.getEast() - b.getWest()) / 4;
  const dy = (b.getNorth() - b.getSouth()) / 4;
  void loadResorts(resortsInView(state.resorts, [lng - dx, lat - dy, lng + dx, lat + dy]));
});

/** The run conventions the legend should explain: the resort in view's, or, zoomed out, every one loaded so far. */
function conventionsInView(): RunConvention[] {
  const inView = state.resort && state.data[state.resort.id];
  return conventionsOf(inView ? [inView.runs] : Object.values(state.data).map((d) => d.runs));
}

/** Moves the map to a resort. It starts loading right away rather than when the flight ends; resolves once loaded. */
function goToResort(r: ResortIndexEntry, animate = true): Promise<void> {
  const loaded = loadResorts([r]);
  const view = { center: r.center, zoom: r.zoom };
  if (animate) map.flyTo({ ...view, essential: true });
  else map.jumpTo(view);
  return loaded;
}

/** Starts the map where a link points, and keeps the first GPS fix from moving it away. */
function openLink(target: LinkTarget): Promise<void> {
  state.autoPicked = true;
  // Jumping fires moveend right away, so updateView has run by the time this returns.
  openingLink = true;
  try {
    if ('resort' in target) return goToResort(target.resort, false);
    map.jumpTo(target);
    return Promise.resolve();
  } finally {
    openingLink = false;
  }
}

// ---------------------------------------------------------------- status

/** Fetches these resorts' statuses: all of them when forced, otherwise only those that are due. */
async function refreshStatus(resorts: ResortIndexEntry[], force: boolean): Promise<void> {
  const due = resorts.filter((r) => !loadingStatus.has(r.id) && (force || statusDue(r.id, state.statuses[r.id])));
  if (!due.length) return;
  for (const r of due) loadingStatus.add(r.id);
  renderStatusUI();
  try {
    const results = await Promise.all(due.map(async (r) => ({ id: r.id, ...(await loadStatus(r.id)) })));
    let offline = false;
    for (const res of results) {
      state.statuses[res.id] = res.status;
      offline ||= res.offline;
    }
    state.offline = offline || !navigator.onLine;
    drawSki();
    if (force && offline) toast('No connection — showing the last known status');
  } finally {
    for (const r of due) loadingStatus.delete(r.id);
    renderStatusUI();
  }
}

/** What the pill says when there's no resort in view whose status it could describe. */
const noResortText = () => (map.getZoom() < SKI_MINZOOM ? 'Zoom in for status' : 'Pan to a resort for status');

function refreshNow(): void {
  const resorts = neededResorts();
  if (resorts.length) void refreshStatus(resorts, true);
  else toast(noResortText());
}

/** How old a resort's status is, or why there is none, and the colour that goes with it. */
function statusAge(r: ResortIndexEntry): { text: string; level: '' | 'ok' | 'warn' | 'bad' } {
  const s = state.statuses[r.id];
  const f = freshness(s);
  const text =
    f === 'none'
      ? loadingStatus.has(r.id)
        ? 'Loading status…'
        : 'No status yet'
      : f === 'unavailable'
        ? 'Status unavailable'
        : f === 'no-source'
          ? 'No live status here'
          : f === 'kept'
            ? `Before closing, ${ago(s!.fetched_at)}`
            : `Status updated ${ago(s!.fetched_at)}`;
  const level = f === 'no-source' || (f === 'kept' && !state.offline) ? '' : f === 'fresh' && !state.offline ? 'ok' : f === 'stale' || state.offline ? 'warn' : 'bad';
  return { text, level };
}

function renderStatusUI(): void {
  renderResortView();
  const label = document.getElementById('fresh')!;
  const refresh = document.getElementById('refresh-btn')!;
  const refreshing = loadingStatus.size > 0;
  refresh.classList.toggle('spinning', refreshing);
  refresh.setAttribute('aria-busy', String(refreshing));
  const s = state.resort && state.statuses[state.resort.id];
  const f = freshness(s);
  const { text, level } = state.resort ? statusAge(state.resort) : { text: noResortText(), level: '' };
  // Today's closing time of the resort in view, as a second line (the first then drops "Status" to fit a phone).
  const closing = s?.ok ? resortClosing(s, Date.now()) : undefined;
  label.replaceChildren(el('span', {}, closing ? text.replace(/^Status updated/, 'Updated') : text));
  if (closing) {
    const line =
      closing.phase === 'before'
        ? `Lifts open ${closing.opens}`
        : closing.phase === 'after'
          ? `Lifts ${closing.opens}–${closing.closes}`
          : `Lifts close ${closing.closes} · ${duration(closing.minutesLeft)}`;
    label.append(el('span', { class: `hours-line${closing.phase === 'closing' ? ' closing' : ''}` }, line));
  }
  label.className = `pill fresh ${level}${closing ? ' with-hours' : ''}`;
  if (s && s.ok && !s.no_source) {
    const r = s.counts.runs, l = s.counts.lifts;
    label.title = `${r.open}/${r.total} runs and ${l.open}/${l.total} lifts open`;
  } else label.removeAttribute('title');

  const banners: { level: BannerLevel; text: string; action?: { label: string; run: () => void } }[] = [];
  const missing = failedData.size ? neededResorts().filter((r) => failedData.has(r.id)).map((r) => r.name).join(', ') : '';
  if (missing) banners.push({ level: 'error', text: state.offline ? `The map needs a connection — couldn't load ${missing}.` : `Couldn't load the map data for ${missing}.` });
  // Not a toast: the first GPS fix (or its error) would replace it at once.
  if (state.brokenLink) {
    banners.push({
      level: 'info',
      text: 'That link didn’t work, so the map opened as usual.',
      action: { label: 'OK', run: dismissBrokenLink },
    });
  }
  // Other banners only explain a map that's wrong or missing; an old status is told by the pill alone.
  if (state.resort && f === 'unavailable') banners.push({ level: 'error', text: `Live status for ${state.resort.name} is unavailable right now (the resort's website didn't answer). Its runs and lifts are shown grey.` });
  setBanners(banners);
}

function dismissBrokenLink(): void {
  state.brokenLink = false;
  renderStatusUI();
}

// ---------------------------------------------------------------- resort view

const metricsCache = new Map<string, Metrics>();
/** A resort's metrics once its map data is loaded; drawSki drops them when any status or map data changes. */
function metricsOf(r: ResortIndexEntry): Metrics | undefined {
  const data = state.data[r.id];
  if (!data) return undefined;
  let m = metricsCache.get(r.id);
  if (!m) {
    m = resortMetrics(data, state.statuses[r.id], [...(state.runs?.features ?? []), ...(state.lifts?.features ?? [])]);
    metricsCache.set(r.id, m);
  }
  return m;
}

/** The resort view that's open: it stays on its resort while the map moves on. */
let openView: { resort: ResortIndexEntry; body: HTMLElement } | undefined;

const resortViewBtn = document.getElementById('resort-view-btn')!;

/** Updates the button of the resort in view, and the open view, to the latest status. */
function renderResortView(): void {
  const summary = state.resort && metricsOf(state.resort);
  resortViewBtn.hidden = !summary;
  if (summary) {
    const [runs, lifts] = summaryLines(summary);
    resortViewBtn.querySelector('.summary')!.replaceChildren(el('strong', {}, runs), el('span', {}, lifts));
  }
  if (!openView) return;
  const next = resortViewBody(openView.resort);
  if (!next || next.isEqualNode(openView.body)) return;
  openView.body.replaceWith(next);
  openView.body = next;
}

function resortViewBody(r: ResortIndexEntry): HTMLElement | undefined {
  const m = metricsOf(r);
  if (!m) return undefined;
  const s = state.statuses[r.id];
  const age = statusAge(r);
  const why = s?.no_source
    ? `Skiable has no live status for ${r.name}, so check with the resort what's open.`
    : s && !s.ok
      ? "The resort's website didn't answer, so what's open is unknown right now."
      : s && !anyKnown(m)
        ? "None of the resort's runs and lifts could be matched to the map, so what's open is unknown."
        : undefined;
  return el(
    'div',
    { class: 'resort-view' },
    el('p', { class: `age ${age.level}` }, age.text),
    why && el('p', {}, why),
    metricsTable(m),
    el(
      'p',
      { class: 'muted small' },
      'Counted from the lines on this map, so the resort’s own totals can differ. A run or lift drawn in several pieces counts once, as open if any piece is. Pieces without a name add to the length only.',
    ),
    anyKnown(m) && el('p', { class: 'muted small' }, 'Unknown: on the map, but not found in the resort’s status list.'),
    s?.source.length ? el('p', { class: 'muted small' }, 'Status from ', ...s.source.flatMap((src, i) => [i ? ', ' : '', el('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.name)])) : null,
  );
}

function showResortView(r: ResortIndexEntry): void {
  const body = resortViewBody(r);
  if (!body) return;
  openSheet(r.name, body);
  openView = { resort: r, body };
  onSheetClose(() => (openView = undefined));
}

resortViewBtn.addEventListener('click', () => state.resort && showResortView(state.resort));

// ---------------------------------------------------------------- tap details

function featureAt(point: maplibregl.Point): maplibregl.MapGeoJSONFeature | undefined {
  const pad = 22; // glove-sized hit box
  const box: [maplibregl.PointLike, maplibregl.PointLike] = [
    [point.x - pad, point.y - pad],
    [point.x + pad, point.y + pad],
  ];
  for (const layers of [TAP_LAYERS.lifts, TAP_LAYERS.runs]) {
    const hits = map.queryRenderedFeatures(box, { layers: layers.filter((l) => map.getLayer(l)) });
    if (hits.length) return hits[0];
  }
  return map.queryRenderedFeatures(point, { layers: TAP_LAYERS.areas.filter((l) => map.getLayer(l)) })[0];
}

const STATUS_TEXT = { open: 'Open', closed: 'Closed', unknown: 'Status unknown' } as const;

/** The outlined run or lift. `osm` finds it again when a neighbouring resort's copy of it is drawn instead. */
let selected: { resort: string; id: number; lift: boolean; osm: string } | undefined;

function applySelection(): void {
  const filters = selectedFilters(selected);
  for (const k of Object.keys(SELECTED_LAYERS) as (keyof typeof SELECTED_LAYERS)[]) {
    if (map.getLayer(SELECTED_LAYERS[k])) map.setFilter(SELECTED_LAYERS[k], filters[k]);
  }
}

/** Outlines the tapped run or lift (a station tap outlines its whole lift); undefined clears it. */
function highlight(f: maplibregl.MapGeoJSONFeature | undefined, osm: string[] = []): void {
  const p = f?.properties as Record<string, unknown> | undefined;
  const lift = f?.layer.source === 'lifts' || f?.layer.source === 'lift-stations';
  const id = Number(f?.layer.source === 'lift-stations' ? p?.fid : f?.id);
  selected = p && typeof p.resort === 'string' && Number.isFinite(id) ? { resort: p.resort, id, lift, osm: osm.join(',') } : undefined;
  applySelection();
}

/** Keeps the outline when a resort that loaded later took over drawing the selected run or lift. */
function reselect(): void {
  const sel = selected;
  if (!sel) return;
  const copies = (sel.lift ? state.lifts : state.runs)?.features.filter((f) => f.properties.osm.join(',') === sel.osm) ?? [];
  if (!copies.length || copies.some((f) => f.properties.resort === sel.resort)) return;
  selected = { ...sel, resort: String(copies[0].properties.resort), id: Number(copies[0].id) };
  applySelection();
}

// ---------------------------------------------------------------- run profile

let scrubMarker: maplibregl.Marker | undefined;

function clearScrub(): void {
  scrubMarker?.remove();
  scrubMarker = undefined;
}

/** Marks the point the profile chart is scrubbed to, and pans it into the strip of map between the top bar and the sheet if it's hidden. */
function showScrub(coords: [number, number][], fraction: number | undefined): void {
  if (fraction === undefined) return clearScrub();
  const at = pointAlong(coords, fraction);
  scrubMarker ??= new maplibregl.Marker({ element: el('div', { class: 'scrub-dot' }) });
  scrubMarker.setLngLat(at).addTo(map);
  if (map.isMoving()) return;
  const bottom = (id: string) => document.getElementById(id)?.getBoundingClientRect().bottom ?? 0;
  const top = Math.max(bottom('top'), bottom('banners'));
  const cardTop = document.querySelector('.sheet-card')?.getBoundingClientRect().top ?? window.innerHeight;
  const box = map.getContainer().getBoundingClientRect();
  const p = map.project(at);
  const y = box.top + p.y;
  const margin = 16;
  if (p.x < margin || p.x > box.width - margin || y < top + margin || y > cardTop - margin) {
    map.easeTo({ center: at, offset: [0, (top + cardTop) / 2 - box.top - box.height / 2], duration: 300 });
  }
}

/** The run's elevation profile, filled in once its resort's profiles have loaded; nothing when there's none. */
function profileSlot(f: maplibregl.MapGeoJSONFeature, resort: ResortIndexEntry | undefined): HTMLElement | null {
  if (!resort || f.id === undefined) return null;
  const run = state.data[resort.id]?.runs.features.find((x) => x.id === f.id);
  if (!run || run.geometry.type !== 'LineString') return null;
  const coords = run.geometry.coordinates as [number, number][];
  const slot = el('div', {});
  loadProfiles(new URL(`data/${resort.id}/profiles.json`, ROOT).href)
    .then((profiles) => {
      const p = profiles[String(f.id)];
      if (!p || !slot.isConnected) return;
      slot.replaceWith(renderProfile(p, { convention: run.properties.conv!, uses: run.properties.uses, onScrub: (fr) => showScrub(coords, fr) }));
    })
    .catch(() => slot.isConnected && slot.replaceWith(el('p', { class: 'muted small' }, 'Couldn’t load the elevation profile.')));
  return slot;
}

function showFeature(f: maplibregl.MapGeoJSONFeature): void {
  const p = f.properties as Record<string, unknown>;
  // GeoJSON properties come back from the worker with arrays serialized as JSON strings.
  const osm: string[] = typeof p.osm === 'string' ? JSON.parse(p.osm) : ((p.osm as string[]) ?? []);
  const isLift = f.layer.source === 'lifts' || f.layer.source === 'lift-stations';
  const resort = state.resorts.find((r) => r.id === p.resort);
  const s = resort && state.statuses[resort.id];
  const usable = s?.ok ? s : undefined;
  const st = featureStatus(osm, usable);
  const items = itemsForFeature(osm, usable);
  const title = (p.label as string) || (isLift ? 'Unnamed lift' : 'Unnamed run');
  const kind = isLift ? String(p.liftType ?? 'lift').replace(/_/g, ' ') : difficultyName(p.difficulty, p.conv as RunConvention);
  // Today's hours (only when the status is from today, in the resort's timezone).
  const now = Date.now();
  const today = usable && hoursUsable(usable, now) ? usable : undefined;
  const fh = today && featureHours(osm, today);
  const minutes = today && localClock(now, today.timezone!).minutes;
  const chipText = st === 'open' && fh && minutes !== undefined ? openChipText(fh.hours, minutes) : STATUS_TEXT[st];
  const ownHours = (it: (typeof items)[number]) => (today && items.length > 1 && it.hours ? ` · ${hoursText(effectiveHours(it, today)!.hours)}` : '');
  openPeekSheet(
    title,
    el('div', { class: 'feature-meta' }, el('span', { class: `status-chip ${st}` }, chipText), el('span', { class: 'muted' }, resort ? `${kind} · ${resort.name}` : kind)),
    fh
      ? el(
          'p',
          { class: 'hours' },
          el('strong', {}, 'Hours today: '),
          hoursText(fh.hours),
          fh.resortWide ? el('span', { class: 'muted small' }, ' (resort-wide)') : null,
          fh.hours.note ? el('span', { class: 'muted small' }, ` — ${fh.hours.note}`) : null,
        )
      : null,
    isLift ? null : profileSlot(f, resort),
    items.length
      ? el(
          'div',
          {},
          el('h3', {}, items.length > 1 ? 'Resort reports' : 'Resort reports it as'),
          el('ul', { class: 'items' }, ...items.map((it) => el('li', {}, el('strong', {}, it.source_name), ` — ${STATUS_TEXT[it.status]}${it.sector ? ` (${it.sector})` : ''}${ownHours(it)}`, it.basis ? el('span', { class: 'muted small' }, ` · ${it.basis}`) : null))),
        )
      : el('p', {}, s?.no_source ? `Skiable has no live status for ${resort!.name}, so check with the resort what's open.` : s?.ok ? "The resort's status page doesn't list this one (or it couldn't be matched), so its status is unknown." : 'No live status available.'),
    s && !s.no_source && el('p', { class: 'muted' }, `Last update: ${new Date(s.fetched_at).toLocaleString()} (${ago(s.fetched_at)})`),
    s?.source.length ? el('p', { class: 'muted' }, 'Source: ', ...s.source.flatMap((src, i) => [i ? ', ' : '', el('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.name)])) : null,
    el('p', { class: 'muted small' }, `OpenStreetMap: ${osm.join(', ')}`),
  );
  onSheetClose(clearScrub);
  // After openPeekSheet: opening it runs the previous sheet's cleanup, which clears the old outline.
  highlight(f, osm);
  onSheetClose(() => highlight(undefined));
}

/** The resort dot at (or nearest to) a tap; there are none once zoomed in to runs and lifts. */
function resortDotAt(point: maplibregl.Point): ResortIndexEntry | undefined {
  const pad = 22;
  const layers = RESORT_LAYERS.filter((l) => map.getLayer(l));
  const ids = new Set(map.queryRenderedFeatures([[point.x - pad, point.y - pad], [point.x + pad, point.y + pad]], { layers }).map((f) => f.properties.id));
  const away = (r: ResortIndexEntry) => map.project(r.center).dist(point);
  return state.resorts.filter((r) => ids.has(r.id)).sort((a, b) => away(a) - away(b))[0];
}

/** The user chose this resort, so the first GPS fix no longer moves the map to the nearest one. */
function pickResort(r: ResortIndexEntry): void {
  localStorage.setItem(LS_RESORT + '.manual', '1');
  // Here too, because updateView only remembers a change of resort, and a link may already have opened this one.
  localStorage.setItem(LS_RESORT, r.id);
  state.brokenLink = false;
  closeSheet();
  void goToResort(r);
}

map.on('click', (e) => {
  const dot = resortDotAt(e.point);
  if (dot) return pickResort(dot);
  const f = featureAt(e.point);
  if (f) showFeature(f);
  // Only a peek sheet lets taps through to the map; tapping empty map dismisses it like the backdrop does.
  else if (sheetOpen()) closeSheet();
});

// ---------------------------------------------------------------- GPS / follow

const followBtn = document.getElementById('follow-btn')!;
function setFollow(on: boolean): void {
  state.follow = on;
  followBtn.classList.toggle('active', on);
  followBtn.setAttribute('aria-pressed', String(on));
  const fix = currentFix();
  if (on && fix) map.easeTo({ center: [fix.lon, fix.lat], zoom: Math.max(map.getZoom(), 15), duration: 600 });
}

followBtn.addEventListener('click', () => {
  if (needsCompassPermission()) void enableCompass(); // iOS: must be inside the tap handler
  startGps();
  setFollow(!state.follow || !currentFix());
  if (!currentFix()) toast('Finding your location…');
});
map.on('dragstart', (e) => {
  if ((e as { originalEvent?: Event }).originalEvent) setFollow(false);
});

function nearestResort(lon: number, lat: number): { resort: ResortIndexEntry; km: number } | undefined {
  return state.resorts
    .map((r) => ({ resort: r, km: distanceKm([lon, lat], r.center) }))
    .sort((a, b) => a.km - b.km)[0];
}

let lastFollowMove = 0;
onFix((fix, error) => {
  if (error) {
    followBtn.classList.remove('active');
    state.follow = false;
    toast(error);
    return;
  }
  drawMe(fix);
  if (!fix) return;
  if (!state.autoPicked) {
    state.autoPicked = true;
    // Once per launch: show the resort you're standing in (or the nearest one on first use).
    const here = resortAt(fix.lon, fix.lat, 0);
    const firstUse = !localStorage.getItem(LS_RESORT + '.manual');
    const target = here ?? (firstUse ? nearestResort(fix.lon, fix.lat)?.resort : undefined);
    if (target && target.id !== state.resort?.id) {
      void goToResort(target);
      toast(`Showing ${target.name}`);
    }
  }
  if (state.follow && Date.now() - lastFollowMove > 1500) {
    lastFollowMove = Date.now();
    map.easeTo({ center: [fix.lon, fix.lat], duration: 500 });
  }
});

// ---------------------------------------------------------------- resort picker

function showResorts(): void {
  const fix = currentFix();
  const rows = [...state.resorts]
    .map((r) => ({ r, km: fix ? distanceKm([fix.lon, fix.lat], r.center) : undefined }))
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || a.r.name.localeCompare(b.r.name));
  openSheet(
    'Resorts',
    el(
      'ul',
      { class: 'resort-list' },
      ...rows.map(({ r, km }) =>
        el(
          'li',
          { class: r.id === state.resort?.id ? 'current' : undefined },
          el(
            'button',
            {
              class: 'resort-pick',
              onclick: () => pickResort(r),
            },
            el('span', { class: 'resort-title' }, r.name),
            el('span', { class: 'muted' }, `${r.country}${km !== undefined ? ` · ${km < 10 ? km.toFixed(1) : Math.round(km)} km away` : ''}`),
          ),
        ),
      ),
    ),
  );
}

document.getElementById('resort-btn')!.addEventListener('click', showResorts);
document.getElementById('refresh-btn')!.addEventListener('click', refreshNow);
document.getElementById('fresh')!.addEventListener('click', refreshNow);

// ---------------------------------------------------------------- address / share

function currentViewLink(): string {
  const { lat, lng } = map.getCenter().wrap();
  return viewLink(ROOT, lat, lng, map.getZoom());
}

// Replaced, not pushed, so Back leaves the app.
const updateAddress = addressUpdater((url) => {
  if (url !== location.href) history.replaceState(history.state, '', url);
});

/** From here on the address follows the map. Call it only once the link in the address has been read. */
function keepAddressCurrent(): void {
  updateAddress(currentViewLink());
  map.on('moveend', () => updateAddress(currentViewLink()));
}

async function shareView(): Promise<void> {
  const url = currentViewLink();
  closeSheet();
  // Desktop browsers may have a share dialog too, but there a copied link is quicker to use.
  if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: state.resort ? `${state.resort.name} on Skiable` : 'Skiable', url });
      return;
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') return; // closed without sharing
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied');
  } catch {
    // No clipboard, e.g. over plain http on the local network.
    openSheet('Share this view', el('p', {}, 'Copy this link:'), el('p', { class: 'share-link' }, url));
  }
}

// ---------------------------------------------------------------- menu / install

let installPrompt: (Event & { prompt: () => Promise<void> }) | undefined;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e as typeof installPrompt;
});

const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function showIOSInstall(): void {
  openSheet(
    'Install Skiable',
    el('ol', { class: 'steps' }, el('li', {}, 'Tap the Share button ', el('span', { class: 'share-icon', 'aria-hidden': 'true' }, '⬆'), ' in Safari’s toolbar.'), el('li', {}, 'Choose “Add to Home Screen”.'), el('li', {}, 'Open Skiable from its new icon.')),
    el('p', { class: 'muted small' }, 'Installed, it runs full-screen and gets its own icon and app-switcher entry.'),
  );
}

document.getElementById('menu-btn')!.addEventListener('click', () => {
  openSheet(
    'Skiable',
    el('div', { class: 'menu' },
      el('button', { class: 'menu-item', onclick: showResorts }, 'Resorts'),
            el('button', { class: 'menu-item', onclick: () => void shareView() }, 'Share this view'),
      el('button', { class: 'menu-item', onclick: () => showLegend(conventionsInView()) }, 'Map legend'),
      !isStandalone() && (installPrompt || isIOS())
        ? el('button', { class: 'menu-item', onclick: () => (installPrompt ? void installPrompt.prompt() : showIOSInstall()) }, 'Install app')
        : null,
      el('button', { class: 'menu-item', onclick: () => void showDebug(state.resorts, ROOT) }, 'Debug: status and matching'),
    ),
    el('p', { class: 'muted small' },
      'Runs & lifts: OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL), Skimap.org, Who’s On First. Base map: OpenFreeMap, © OpenMapTiles, © OpenStreetMap. Terrain: © Mapterhorn. Style adapted from OpenSkiMap.org (Apache-2.0). Status from each resort’s website.',
    ),
  );
});

document.getElementById('sheet')!.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeSheet();
});

// ---------------------------------------------------------------- lifecycle

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void loadResorts(neededResorts(), true);
});
window.addEventListener('online', () => {
  state.offline = false;
  if (usingFallback) void applyStyle();
  void loadResorts(neededResorts(), true);
});
window.addEventListener('offline', () => {
  state.offline = true;
  renderStatusUI();
});
// Keeps "updated N min ago" and the closing-time line honest. Never touches the network.
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  renderStatusUI();
}, 30_000);

/**
 * An iPhone may start the installed app at the address it was installed from, which isn't a link someone opened: links
 * open in Safari there, never in the installed app. Reloading it still keeps the view.
 */
function launchedFromIOSIcon(): boolean {
  const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return isIOS() && isStandalone() && nav?.type === 'navigate';
}

async function boot(): Promise<void> {
  try {
    const index = await fetchJSON<{ resorts: ResortIndexEntry[] }>('data/resorts.json');
    state.resorts = index.resorts;
  } catch {
    setBanners([{ level: 'error', text: 'Couldn’t load the resort list. Check your connection and reopen the app.', action: { label: 'Retry', run: () => location.reload() } }]);
    return;
  }
  const link = launchedFromIOSIcon() ? undefined : parseLink(location.search, state.resorts);
  state.brokenLink = link === 'broken';
  const saved = state.resorts.find((r) => r.id === localStorage.getItem(LS_RESORT));
  const loaded =
    link && link !== 'broken'
      ? openLink(link)
      : goToResort(saved ?? state.resorts.find((r) => r.id === FIRST_RESORT) ?? state.resorts[0], false);
  keepAddressCurrent();
  void applyStyle();
  await loaded;
  startGps();
  if (isIOS() && !isStandalone() && !localStorage.getItem(LS_IOS_HINT)) {
    localStorage.setItem(LS_IOS_HINT, '1');
    showIOSInstall();
  }
}

void boot();
