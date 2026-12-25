/// <reference lib="webworker" />
// Service worker: precaches the app shell (so the app opens with no signal) and keeps the resort index
// available offline. The map itself (OpenFreeMap, Mapterhorn) always comes from the network.
// Live status (status/*.json) is never cached here; the page keeps its own last-known copy.
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { META_CACHE } from './shared.ts';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

self.addEventListener('install', (event) => {
  void self.skipWaiting();
  event.waitUntil(cacheResortIndex());
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/** The page asks for the resort index before this worker controls it, so a first visit alone wouldn't cache it. */
async function cacheResortIndex(): Promise<void> {
  try {
    await networkFirst(new Request(new URL('data/resorts.json', self.registration.scope)));
  } catch {
    // The next visit caches it.
  }
}

async function networkFirst(request: Request): Promise<Response> {
  const cache = await caches.open(META_CACHE);
  try {
    const res = await fetch(request, { cache: 'no-cache' });
    if (res.ok) await cache.put(request.url.split('?')[0], res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(request.url.split('?')[0]);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/\/data\/(resorts\.json|[a-z0-9-]+\/match-report\.json)$/.test(url.pathname)) {
    event.respondWith(networkFirst(request));
  }
});

cleanupOutdatedCaches();
// Links to a place (`?resort=…`, `?at=…`) are the same page, whatever a chat app adds to them.
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] });
