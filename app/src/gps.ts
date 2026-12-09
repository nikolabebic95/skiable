// GPS position + compass heading. Battery-conscious: the position watch runs only while the app is
// visible, the compass listener only while a position is being shown, and map updates are throttled.

export interface Fix {
  lon: number;
  lat: number;
  accuracy: number;
  /** Degrees clockwise from north, if known. */
  heading?: number;
  at: number;
}

type Listener = (fix: Fix | undefined, error?: string) => void;

let watchId: number | undefined;
let wanted = false;
let lastFix: Fix | undefined;
let compass: number | undefined;
let compassAt = 0;
let listeners: Listener[] = [];
let orientationOn = false;

const emit = (error?: string) => listeners.forEach((l) => l(lastFix, error));

export function onFix(l: Listener): void {
  listeners.push(l);
}

export function currentFix(): Fix | undefined {
  return lastFix;
}

function headingOf(pos: GeolocationPosition): number | undefined {
  // Compass first (works standing still); GPS course only while actually moving.
  if (compass !== undefined && Date.now() - compassAt < 3000) return compass;
  const { heading, speed } = pos.coords;
  return heading !== null && !Number.isNaN(heading) && (speed ?? 0) > 1 ? heading : undefined;
}

function startWatch(): void {
  if (watchId !== undefined || !('geolocation' in navigator)) return;
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      lastFix = { lon: pos.coords.longitude, lat: pos.coords.latitude, accuracy: pos.coords.accuracy, heading: headingOf(pos), at: pos.timestamp };
      emit();
    },
    (err) => emit(err.code === err.PERMISSION_DENIED ? 'Location permission denied' : 'Location unavailable'),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
  startCompass();
}

function stopWatch(): void {
  if (watchId !== undefined) navigator.geolocation.clearWatch(watchId);
  watchId = undefined;
  stopCompass();
}

export function startGps(): void {
  wanted = true;
  if (document.visibilityState === 'visible') startWatch();
}

export function gpsWanted(): boolean {
  return wanted;
}

document.addEventListener('visibilitychange', () => {
  if (!wanted) return;
  if (document.visibilityState === 'visible') startWatch();
  else stopWatch();
});

// ---- compass ----

type IOSOrientationEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };
type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

function onOrientation(e: IOSOrientationEvent): void {
  let h: number | undefined;
  if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading; // iOS: already clockwise from north
  else if (e.absolute && e.alpha !== null) h = (360 - e.alpha) % 360; // Android deviceorientationabsolute
  if (h === undefined) return;
  const screenAngle = screen.orientation?.angle ?? 0;
  h = (h + screenAngle + 360) % 360;
  const now = Date.now();
  const changed = compass === undefined || Math.abs(((h - compass + 540) % 360) - 180) > 4;
  compass = h;
  compassAt = now;
  // Redraw at most 4x per second and only for visible changes.
  if (lastFix && changed && now - drawnAt > 250) {
    drawnAt = now;
    lastFix = { ...lastFix, heading: h };
    emit();
  }
}
let drawnAt = 0;

function startCompass(): void {
  if (orientationOn) return;
  const ctor = window.DeviceOrientationEvent as OrientationCtor | undefined;
  if (!ctor) return;
  // iOS needs requestPermission() from a tap first (see enableCompass); until then this is a no-op.
  const absolute = 'ondeviceorientationabsolute' in window;
  addEventListener(absolute ? 'deviceorientationabsolute' : 'deviceorientation', onOrientation as EventListener);
  orientationOn = true;
}

function stopCompass(): void {
  window.removeEventListener('deviceorientationabsolute', onOrientation as EventListener);
  window.removeEventListener('deviceorientation', onOrientation as EventListener);
  orientationOn = false;
}

/** iOS: ask for compass access. Must be called from a user tap. Degrades silently if denied. */
export async function enableCompass(): Promise<void> {
  const ctor = window.DeviceOrientationEvent as OrientationCtor | undefined;
  if (!ctor?.requestPermission) return;
  try {
    if ((await ctor.requestPermission()) === 'granted' && wanted && !orientationOn) startCompass();
  } catch {
    /* no heading then */
  }
}

export function needsCompassPermission(): boolean {
  return typeof (window.DeviceOrientationEvent as OrientationCtor | undefined)?.requestPermission === 'function';
}

// ---- geometry for the map ----

function circle(lon: number, lat: number, radiusM: number, from = 0, to = 360, steps = 48): [number, number][] {
  const pts: [number, number][] = [];
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    pts.push([lon + dLon * Math.sin(a), lat + dLat * Math.cos(a)]);
  }
  return pts;
}

export function fixGeoJSON(fix: Fix | undefined): GeoJSON.FeatureCollection {
  if (!fix) return { type: 'FeatureCollection', features: [] };
  const features: GeoJSON.Feature[] = [
    { type: 'Feature', properties: { part: 'accuracy' }, geometry: { type: 'Polygon', coordinates: [circle(fix.lon, fix.lat, Math.max(fix.accuracy, 5))] } },
  ];
  if (fix.heading !== undefined) {
    const cone = circle(fix.lon, fix.lat, 60, fix.heading - 28, fix.heading + 28, 12);
    features.push({ type: 'Feature', properties: { part: 'heading' }, geometry: { type: 'Polygon', coordinates: [[[fix.lon, fix.lat], ...cone, [fix.lon, fix.lat]]] } });
  }
  features.push({ type: 'Feature', properties: { part: 'dot' }, geometry: { type: 'Point', coordinates: [fix.lon, fix.lat] } });
  return { type: 'FeatureCollection', features };
}

export function distanceKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLon = ((b[0] - a[0]) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a[1] * Math.PI) / 180) * Math.cos((b[1] * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
