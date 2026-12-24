import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import mlcontour from 'maplibre-contour';
import type { StyleSpecification } from 'maplibre-gl';
import type { ResortIndexEntry, RunConvention } from '../../scripts/lib/types.ts';
import './styles.css';
import { BASE_STYLE_URL, buildStyle, FALLBACK_BASE, runIcon, SELECTED_LAYERS, selectedFilters, TAP_LAYERS, TERRAIN_MAXZOOM, TERRAIN_TILES } from './mapstyle.ts';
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
  type ResortStatus,
  type SkiCollection,
} from './status-core.ts';
import { cachedStatus, loadStatus } from './status.ts';
import { currentFix, distanceKm, enableCompass, fixGeoJSON, needsCompassPermission, onFix, startGps, type Fix } from './gps.ts';
import { closeSheet, el, onSheetClose, openPeekSheet, openSheet, setBanners, sheetOpen, toast, type BannerLevel } from './ui.ts';
import { loadProfiles, pointAlong, renderProfile } from './profile.ts';
import { showDebug } from './debug.ts';
import { showLegend } from './legend.ts';
import { conventionsOf, difficultyName, withConvention } from './difficulty.ts';

maplibregl.setWorkerUrl(workerUrl);

const ROOT = new URL('./', document.baseURI).href;
const LS_RESORT = 'skiable.resort';
const LS_IOS_HINT = 'skiable.iosHintShown';

const state = {
  resorts: [] as ResortIndexEntry[],
  /** The resort in view (drives the header, the status pill and banners); undefined when zoomed out or elsewhere. */
  resort: undefined as ResortIndexEntry | undefined,
  data: {} as Record<string, { runs: SkiCollection; lifts: SkiCollection }>,
  statuses: {} as Record<string, ResortStatus | undefined>,
  /** Every resort's runs and lifts merged, as drawn. */
  runs: undefined as SkiCollection | undefined,
  lifts: undefined as SkiCollection | undefined,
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
    drawSki();
    drawMe(currentFix());
    collapseAttribution();
  });
}

/** Every resort's runs and lifts, loaded once; they're all on the map at the same time. */
async function loadData(): Promise<void> {
  const failed: string[] = [];
  await Promise.all(
    state.resorts
      .filter((r) => !state.data[r.id])
      .map(async (r) => {
        try {
          const [runs, lifts] = await Promise.all([
            fetchJSON<SkiCollection>(`data/${r.id}/runs.geojson`),
            fetchJSON<SkiCollection>(`data/${r.id}/lifts.geojson`),
          ]);
          state.data[r.id] = { runs: withConvention(labelled(runs), r.run_convention), lifts: labelled(lifts) };
        } catch {
          failed.push(r.name);
        }
      }),
  );
  const names = failed.join(', ');
  state.dataError = !failed.length
    ? undefined
    : state.offline
      ? `The map needs a connection — couldn't load ${names}.`
      : `Couldn't load the map data for ${names}.`;
  drawSki();
  renderStatusUI();
}

// ---------------------------------------------------------------- resort in view

/** Below this zoom no single resort is "in view": the header shows all resorts. */
const FOCUS_MIN_ZOOM = 9;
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

function updateFocus(): void {
  const c = map.getCenter();
  const r = map.getZoom() >= FOCUS_MIN_ZOOM ? resortAt(c.lng, c.lat, FOCUS_RADIUS_KM) : undefined;
  if (r?.id === state.resort?.id && state.resort) return;
  state.resort = r;
  if (r) localStorage.setItem(LS_RESORT, r.id);
  document.getElementById('resort-name')!.textContent = r?.name ?? 'All resorts';
  renderStatusUI();
}
map.on('moveend', updateFocus);

/** The run conventions the legend should explain: the resort in view's, or, zoomed out, every one on the map. */
function conventionsInView(): RunConvention[] {
  const inView = state.resort && state.data[state.resort.id];
  return conventionsOf(inView ? [inView.runs] : Object.values(state.data).map((d) => d.runs));
}

function goToResort(r: ResortIndexEntry, animate = true): void {
  const view = { center: r.center, zoom: r.zoom };
  if (animate) map.flyTo({ ...view, essential: true });
  else map.jumpTo(view);
}

// ---------------------------------------------------------------- status

/** The status the pill describes: the resort in view, or, zoomed out, the oldest one (so it never overstates freshness). */
function shownStatus(): ResortStatus | undefined {
  if (state.resort) return state.statuses[state.resort.id];
  const all = state.resorts.map((r) => state.statuses[r.id]).filter((s): s is ResortStatus => !!s);
  const ok = all.filter((s) => s.ok).sort((a, b) => Date.parse(a.fetched_at) - Date.parse(b.fetched_at));
  return ok[0] ?? all[0];
}

async function refreshStatus(force: boolean): Promise<void> {
  if (!state.resorts.length || state.refreshing) return;
  state.refreshing = true;
  renderStatusUI();
  try {
    const results = await Promise.all(state.resorts.map(async (r) => ({ id: r.id, ...(await loadStatus(r.id, { force })) })));
    let offline = false;
    for (const res of results) {
      state.statuses[res.id] = res.status;
      offline ||= res.offline;
    }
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
  const s = shownStatus();
  const f = freshness(s);
  const text =
    f === 'none'
      ? state.refreshing
        ? 'Loading status…'
        : 'No status yet'
      : f === 'unavailable'
        ? 'Status unavailable'
        : `Status updated ${ago(s!.fetched_at)}`;
  // Today's closing time of the resort in view, as a second line (the first then drops "Status" to fit a phone).
  const closing = state.resort && s?.ok ? resortClosing(s, Date.now()) : undefined;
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
  label.className = `pill fresh ${f === 'fresh' && !state.offline ? 'ok' : f === 'stale' || state.offline ? 'warn' : 'bad'}${closing ? ' with-hours' : ''}`;
  if (s && s.ok) {
    const r = s.counts.runs, l = s.counts.lifts;
    label.title = `${r.open}/${r.total} runs and ${l.open}/${l.total} lifts open`;
  }

  const banners: { level: BannerLevel; text: string; action?: { label: string; run: () => void } }[] = [];
  if (state.dataError) banners.push({ level: 'error', text: state.dataError });
  // Banners only explain a map that's wrong or missing; an old status is told by the pill alone.
  if (state.resort && f === 'unavailable') banners.push({ level: 'error', text: `Live status for ${state.resort.name} is unavailable right now (the resort's website didn't answer). Its runs and lifts are shown grey.` });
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

/** Outlines the tapped run or lift (a station tap outlines its whole lift); undefined clears it. */
function highlight(f: maplibregl.MapGeoJSONFeature | undefined): void {
  const p = f?.properties as Record<string, unknown> | undefined;
  const lift = f?.layer.source === 'lifts' || f?.layer.source === 'lift-stations';
  const id = Number(f?.layer.source === 'lift-stations' ? p?.fid : f?.id);
  const sel = p && typeof p.resort === 'string' && Number.isFinite(id) ? { resort: p.resort, id, lift } : undefined;
  const filters = selectedFilters(sel);
  for (const k of Object.keys(SELECTED_LAYERS) as (keyof typeof SELECTED_LAYERS)[]) {
    if (map.getLayer(SELECTED_LAYERS[k])) map.setFilter(SELECTED_LAYERS[k], filters[k]);
  }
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
      : el('p', {}, s?.ok ? "The resort's status page doesn't list this one (or it couldn't be matched), so its status is unknown." : 'No live status available.'),
    s && el('p', { class: 'muted' }, `Last update: ${new Date(s.fetched_at).toLocaleString()} (${ago(s.fetched_at)})`),
    s?.source.length ? el('p', { class: 'muted' }, 'Source: ', ...s.source.flatMap((src, i) => [i ? ', ' : '', el('a', { href: src.url, target: '_blank', rel: 'noopener' }, src.name)])) : null,
    el('p', { class: 'muted small' }, `OpenStreetMap: ${osm.join(', ')}`),
  );
  onSheetClose(clearScrub);
  // After openPeekSheet: opening it runs the previous sheet's cleanup, which clears the old outline.
  highlight(f);
  onSheetClose(() => highlight(undefined));
}

map.on('click', (e) => {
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
      goToResort(target);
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
                goToResort(r);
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
      el('button', { class: 'menu-item', onclick: () => showLegend(conventionsInView()) }, 'Map legend'),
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
  if (usingFallback) void applyStyle();
  if (state.dataError) void loadData();
  void refreshStatus(false);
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

async function boot(): Promise<void> {
  try {
    const index = await fetchJSON<{ resorts: ResortIndexEntry[] }>('data/resorts.json');
    state.resorts = index.resorts;
  } catch {
    setBanners([{ level: 'error', text: 'Couldn’t load the resort list. Check your connection and reopen the app.', action: { label: 'Retry', run: () => location.reload() } }]);
    return;
  }
  const saved = state.resorts.find((r) => r.id === localStorage.getItem(LS_RESORT));
  for (const r of state.resorts) state.statuses[r.id] = cachedStatus(r.id);
  goToResort(saved ?? state.resorts[0], false);
  updateFocus();
  void applyStyle();
  await Promise.all([loadData(), refreshStatus(false)]);
  startGps();
  if (isIOS() && !isStandalone() && !localStorage.getItem(LS_IOS_HINT)) {
    localStorage.setItem(LS_IOS_HINT, '1');
    showIOSInstall();
  }
}

void boot();
