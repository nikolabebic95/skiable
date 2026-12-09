import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import mlcontour from 'maplibre-contour';
import type { StyleSpecification } from 'maplibre-gl';
import type { ResortIndexEntry } from '../../scripts/lib/types.ts';
import './styles.css';
import { BASE_STYLE_URL, buildStyle, FALLBACK_BASE, TAP_LAYERS, TERRAIN_MAXZOOM, TERRAIN_TILES } from './mapstyle.ts';
import { ago, annotate, freshness, itemsForFeature, featureStatus, type ResortStatus, type SkiCollection, type SkiFeature } from './status-core.ts';
import { cachedStatus, loadStatus } from './status.ts';
import { currentFix, distanceKm, enableCompass, fixGeoJSON, needsCompassPermission, onFix, startGps, type Fix } from './gps.ts';
import { closeSheet, el, openSheet, setBanners, toast, type BannerLevel } from './ui.ts';
import { showDebug } from './debug.ts';
import { showLegend } from './legend.ts';

maplibregl.setWorkerUrl(workerUrl);

const ROOT = new URL('./', document.baseURI).href;
const LS_RESORT = 'skiable.resort';
const LS_IOS_HINT = 'skiable.iosHintShown';

const state = {
  resorts: [] as ResortIndexEntry[],
  resort: undefined as ResortIndexEntry | undefined,
  runs: undefined as SkiCollection | undefined,
  lifts: undefined as SkiCollection | undefined,
  status: undefined as ResortStatus | undefined,
  offline: !navigator.onLine,
  refreshing: false,
  follow: false,
  autoPicked: false,
  dataError: undefined as string | undefined,
};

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

/** OpenFreeMap's base style, fetched once per launch. A failed fetch is retried on the next resort change. */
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

/** Station dots at both ends of each lift, carrying the lift's properties (so they're tappable). */
function stations(fc: SkiCollection): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const f of fc.features) {
    if (f.geometry.type !== 'LineString') continue;
    const coords = f.geometry.coordinates as [number, number][];
    for (const c of [coords[0], coords[coords.length - 1]]) {
      features.push({ type: 'Feature', properties: f.properties, geometry: { type: 'Point', coordinates: c } });
    }
  }
  return { type: 'FeatureCollection', features };
}

function source(id: string): maplibregl.GeoJSONSource | undefined {
  return map.getSource(id) as maplibregl.GeoJSONSource | undefined;
}

function drawSki(): void {
  // Not map.isStyleLoaded(): that stays false while any tile source is still loading.
  if (!state.runs || !state.lifts) return;
  const runs = annotate(state.runs, state.status);
  const lifts = annotate(state.lifts, state.status);
  source('runs')?.setData(runs as GeoJSON.FeatureCollection);
  source('lifts')?.setData(lifts as GeoJSON.FeatureCollection);
  source('lift-stations')?.setData(stations(lifts));
}

function drawMe(fix: Fix | undefined): void {
  source('me')?.setData(fixGeoJSON(fix));
}

async function fetchJSON<T>(path: string): Promise<T> {
  const res = await fetch(new URL(path, ROOT).href);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function selectResort(resort: ResortIndexEntry, opts: { fly?: boolean } = {}): Promise<void> {
  const changed = state.resort?.id !== resort.id;
  state.resort = resort;
  localStorage.setItem(LS_RESORT, resort.id);
  document.getElementById('resort-name')!.textContent = resort.name;
  if (changed) {
    state.runs = state.lifts = undefined;
    state.status = cachedStatus(resort.id);
    state.dataError = undefined;
    if (opts.fly !== false) map.jumpTo({ center: resort.center, zoom: resort.zoom });
    const base = await loadBaseStyle();
    if (state.resort?.id !== resort.id) return;
    map.setStyle(buildStyle(base, { convention: resort.run_convention, contourTiles: base === FALLBACK_BASE ? undefined : contourTilesUrl() }), { diff: false });
    map.once('style.load', () => {
      drawSki();
      drawMe(currentFix());
      collapseAttribution();
    });
    try {
      const [runs, lifts] = await Promise.all([
        fetchJSON<SkiCollection>(`data/${resort.id}/runs.geojson`),
        fetchJSON<SkiCollection>(`data/${resort.id}/lifts.geojson`),
      ]);
      if (state.resort?.id !== resort.id) return;
      state.runs = labelled(runs);
      state.lifts = labelled(lifts);
      drawSki();
    } catch {
      state.dataError = state.offline
        ? `${resort.name} needs a connection — the map isn't available offline.`
        : `Couldn't load the ${resort.name} map data.`;
    }
  }
  renderStatusUI();
  await refreshStatus(false);
}

// ---------------------------------------------------------------- status

async function refreshStatus(force: boolean): Promise<void> {
  const resort = state.resort;
  if (!resort || state.refreshing) return;
  state.refreshing = true;
  renderStatusUI();
  try {
    const { status, offline } = await loadStatus(resort.id, { force });
    if (state.resort?.id !== resort.id) return;
    state.status = status;
    state.offline = offline || !navigator.onLine;
    drawSki();
    if (force && offline) toast('No connection — showing the last known status');
  } finally {
    state.refreshing = false;
    renderStatusUI();
  }
}

function renderStatusUI(): void {
  const label = document.getElementById('fresh')!;
  const refresh = document.getElementById('refresh-btn')!;
  refresh.classList.toggle('spinning', state.refreshing);
  refresh.setAttribute('aria-busy', String(state.refreshing));
  const s = state.status;
  const f = freshness(s);
  const text =
    f === 'none'
      ? state.refreshing
        ? 'Loading status…'
        : 'No status yet'
      : f === 'unavailable'
        ? 'Status unavailable'
        : `Status updated ${ago(s!.fetched_at)}`;
  label.textContent = text;
  label.className = `pill fresh ${f === 'fresh' && !state.offline ? 'ok' : f === 'stale' || state.offline ? 'warn' : 'bad'}`;
  if (s && s.ok) {
    const r = s.counts.runs, l = s.counts.lifts;
    label.title = `${r.open}/${r.total} runs and ${l.open}/${l.total} lifts open`;
  }

  const banners: { level: BannerLevel; text: string; action?: { label: string; run: () => void } }[] = [];
  if (state.dataError) banners.push({ level: 'error', text: state.dataError });
  if (state.offline) banners.push({ level: 'warn', text: s ? `Offline — status from ${ago(s.fetched_at)}` : 'Offline — no status available' });
  if (f === 'unavailable') banners.push({ level: 'error', text: `Live status for ${state.resort?.name} is unavailable right now (the resort's website didn't answer). Runs and lifts are shown grey.` });
  else if (f === 'expired') banners.push({ level: 'error', text: 'Status is out of date — runs and lifts are shown grey until it refreshes.' });
  else if (f === 'stale' && !state.offline) banners.push({ level: 'warn', text: `Status is ${ago(s!.fetched_at).replace(' ago', '')} old — may be out of date.` });
  setBanners(banners);
}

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

function showFeature(f: maplibregl.MapGeoJSONFeature): void {
  const p = f.properties as Record<string, unknown>;
  // GeoJSON properties come back from the worker with arrays serialized as JSON strings.
  const osm: string[] = typeof p.osm === 'string' ? JSON.parse(p.osm) : ((p.osm as string[]) ?? []);
  const isLift = f.layer.source === 'lifts' || f.layer.source === 'lift-stations';
  const usable = freshness(state.status) === 'fresh' || freshness(state.status) === 'stale' ? state.status : undefined;
  const st = featureStatus(osm, usable);
  const items = itemsForFeature(osm, usable);
  const title = (p.label as string) || (isLift ? 'Unnamed lift' : 'Unnamed run');
  const kind = isLift ? String(p.liftType ?? 'lift').replace(/_/g, ' ') : String(p.difficulty ?? 'run');
  const s = state.status;
  openSheet(
    title,
    el('p', { class: `status-chip ${st}` }, STATUS_TEXT[st]),
    el('p', { class: 'muted' }, kind),
    items.length
      ? el(
          'div',
          {},
          el('h3', {}, items.length > 1 ? 'Resort reports' : 'Resort reports it as'),
          el('ul', { class: 'items' }, ...items.map((it) => el('li', {}, el('strong', {}, it.source_name), ` — ${STATUS_TEXT[it.status]}${it.sector ? ` (${it.sector})` : ''}`))),
        )
      : el('p', {}, s?.ok ? "The resort's status page doesn't list this one (or it couldn't be matched), so its status is unknown." : 'No live status available.'),
    s && el('p', { class: 'muted' }, `Last update: ${new Date(s.fetched_at).toLocaleString()} (${ago(s.fetched_at)})`),
    s?.source.length ? el('p', { class: 'muted' }, 'Source: ', ...s.source.flatMap((src, i) => [i ? ', ' : '', el('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.name)])) : null,
    el('p', { class: 'muted small' }, `OpenStreetMap: ${osm.join(', ')}`),
  );
}

map.on('click', (e) => {
  const f = featureAt(e.point);
  if (f) showFeature(f);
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

function inside(r: ResortIndexEntry, lon: number, lat: number, marginDeg = 0.05): boolean {
  const [w, s, e, n] = r.bbox;
  return lon >= w - marginDeg && lon <= e + marginDeg && lat >= s - marginDeg && lat <= n + marginDeg;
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
    // Once per launch: switch to the resort you're standing in (or the nearest one on first use).
    const here = state.resorts.find((r) => inside(r, fix.lon, fix.lat));
    const firstUse = !localStorage.getItem(LS_RESORT + '.manual');
    const target = here ?? (firstUse ? nearestResort(fix.lon, fix.lat)?.resort : undefined);
    if (target && target.id !== state.resort?.id) {
      void selectResort(target);
      toast(`Switched to ${target.name}`);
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
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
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
              onclick: () => {
                localStorage.setItem(LS_RESORT + '.manual', '1');
                closeSheet();
                void selectResort(r);
              },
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
document.getElementById('refresh-btn')!.addEventListener('click', () => void refreshStatus(true));
document.getElementById('fresh')!.addEventListener('click', () => void refreshStatus(true));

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
      el('button', { class: 'menu-item', onclick: showLegend }, 'Map legend'),
      !isStandalone() && (installPrompt || isIOS())
        ? el('button', { class: 'menu-item', onclick: () => (installPrompt ? void installPrompt.prompt() : showIOSInstall()) }, 'Install app')
        : null,
      el('button', { class: 'menu-item', onclick: () => void showDebug(state.resorts, ROOT) }, 'Debug: matching report'),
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
  if (document.visibilityState === 'visible') void refreshStatus(false);
});
window.addEventListener('online', () => {
  state.offline = false;
  void refreshStatus(false);
});
window.addEventListener('offline', () => {
  state.offline = true;
  renderStatusUI();
});
// Keeps "updated N min ago" honest. Only rewrites a label; never touches the network.
setInterval(() => {
  if (document.visibilityState === 'visible') renderStatusUI();
}, 30_000);

async function boot(): Promise<void> {
  try {
    const index = await fetchJSON<{ resorts: ResortIndexEntry[] }>('data/resorts.json');
    state.resorts = index.resorts;
  } catch {
    setBanners([{ level: 'error', text: 'Couldn’t load the resort list. Check your connection and reopen the app.', action: { label: 'Retry', run: () => location.reload() } }]);
    return;
  }
  const saved = state.resorts.find((r) => r.id === localStorage.getItem(LS_RESORT));
  await selectResort(saved ?? state.resorts[0]);
  startGps();
  if (isIOS() && !isStandalone() && !localStorage.getItem(LS_IOS_HINT)) {
    localStorage.setItem(LS_IOS_HINT, '1');
    showIOSInstall();
  }
}

void boot();
