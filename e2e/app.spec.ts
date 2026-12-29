import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import type { ResortStatus, StatusEntry } from '../scripts/lib/types.ts';

// Runs against the production build with locally extracted data (see playwright.config.ts).
// Live status is replaced by a synthetic one built from the local extract, so results don't depend
// on what's open today.

const RESORT = 'schmitten';
const ON_THE_MOUNTAIN = { latitude: 47.335, longitude: 12.745, accuracy: 12 };
const DATA = join(import.meta.dirname, '..', 'app', 'public', 'data', RESORT);

interface Feature {
  properties: { osm: string[]; name?: string; uses?: string[] };
}
const readFeatures = (file: string): Feature[] => JSON.parse(readFileSync(join(DATA, file), 'utf8')).features;

/** Every downhill run and lift, with every `closedEvery`-th one closed (0 = all open). */
function syntheticStatus(opts: { minutesOld?: number; closedEvery?: number; ok?: boolean; now?: number; hours?: ResortStatus['hours'] } = {}): ResortStatus {
  const { minutesOld = 1, closedEvery = 2, ok = true, now = Date.now(), hours } = opts;
  const runs = readFeatures('runs.geojson').filter((f) => f.properties.uses?.includes('downhill'));
  const lifts = readFeatures('lifts.geojson');
  const items: StatusEntry[] = [
    ...runs.map((f) => ({ kind: 'run' as const, f })),
    ...lifts.map((f) => ({ kind: 'lift' as const, f })),
  ].map(({ kind, f }, i) => ({
    kind,
    source_name: f.properties.name ?? `#${i}`,
    status: closedEvery && i % closedEvery === 0 ? 'closed' : 'open',
    osm_ids: f.properties.osm,
    match: 'name',
  }));
  const count = (kind: 'run' | 'lift') => {
    const list = items.filter((x) => x.kind === kind);
    return { total: list.length, matched: list.length, open: list.filter((x) => x.status === 'open').length, closed: list.filter((x) => x.status === 'closed').length };
  };
  return {
    resort: RESORT,
    ok,
    fetched_at: new Date(now - minutesOld * 60_000).toISOString(),
    source: [{ name: 'test', url: 'https://example.invalid' }],
    ...(ok ? {} : { error: 'source did not answer' }),
    ...(hours ? { timezone: 'Europe/Vienna', hours, hours_basis: 'config' as const } : {}),
    counts: { runs: count('run'), lifts: count('lift') },
    items: ok ? items : [],
    by_osm: {},
  };
}

/**
 * Serves status/<resort>.json from `next()` and counts how often the app asked for it. Neighbouring resorts are
 * on the map too; they get an "unavailable" status so their real status can't change what the tests see.
 */
async function serveStatus(context: BrowserContext, next: () => ResortStatus): Promise<{ count: () => number }> {
  let n = 0;
  await context.route('**/status/*.json*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop()!.replace(/\.json$/, '');
    if (id !== RESORT) {
      const other = { ...syntheticStatus({ ok: false }), resort: id };
      return route.fulfill({ json: other, headers: { 'Cache-Control': 'no-cache' } });
    }
    n++;
    return route.fulfill({ json: next(), headers: { 'Cache-Control': 'no-cache' } });
  });
  return { count: () => n };
}

async function skipIOSHint(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('skiable.iosHintShown', '1'));
}

async function mapReady(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const s = (window as any).skiable;
    return s?.state.runs && s.map.getSource('runs') && s.map.getSource('openmaptiles');
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const { map } = (window as any).skiable;
        if (map.loaded()) return resolve();
        map.once('idle', () => resolve());
        setTimeout(resolve, 15_000);
      }),
  );
}

/** Rendered features per layer in the current view. */
function rendered(page: Page, layers: string[]): Promise<number> {
  return page.evaluate((layers) => {
    const { map } = (window as any).skiable;
    return map.queryRenderedFeatures({ layers: layers.filter((l: string) => map.getLayer(l)) }).length;
  }, layers);
}

function renderedBase(page: Page): Promise<number> {
  return page.evaluate(() => (window as any).skiable.map.queryRenderedFeatures().filter((f: any) => f.source === 'openmaptiles').length);
}

async function snap(page: Page, info: TestInfo, name: string): Promise<void> {
  await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

test.describe('map', () => {
  // WebKit routes requests from a controlling service worker past Playwright's interception, which would
  // serve the real status file instead of the synthetic one. The SW itself is covered by the tests below.
  test.use({ geolocation: ON_THE_MOUNTAIN, permissions: ['geolocation'], serviceWorkers: 'block' });

  test('shows the ski map, my position, closed runs and lifts, and freshness', async ({ page, context }, info) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus({ minutesOld: 3 }));
    await page.goto('./');
    await mapReady(page);

    await expect(page.locator('#resort-name')).toHaveText('Schmittenhöhe');
    await expect(page.locator('#fresh')).toHaveText(/Status updated (just now|\d+ min ago)/);
    await expect(page.locator('#fresh')).toHaveClass(/\bok\b/);

    // Base map, runs and lifts drawn; closed ones on their own (faint dashed) layers.
    await expect.poll(() => renderedBase(page)).toBeGreaterThan(0);
    expect(await rendered(page, ['run-line', 'run-area'])).toBeGreaterThan(0);
    expect(await rendered(page, ['lift-line'])).toBeGreaterThan(0);
    expect(await rendered(page, ['run-closed', 'run-area-closed'])).toBeGreaterThan(0);
    expect(await rendered(page, ['lift-closed'])).toBeGreaterThan(0);

    await expect.poll(() => rendered(page, ['me-dot'])).toBe(1);
    await snap(page, info, 'map');
  });

  test('zooms out and pans anywhere in the world, with a base map there', async ({ page, context }, info) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus());
    await page.goto('./');
    await mapReady(page);
    // Tokyo: far from every resort; the base map is worldwide and the map isn't fenced in.
    expect(await page.evaluate(() => (window as any).skiable.map.getMaxBounds())).toBeNull();
    await page.evaluate(() => (window as any).skiable.map.jumpTo({ center: [139.7, 35.7], zoom: 12 }));
    await expect.poll(() => page.evaluate(() => (window as any).skiable.map.getCenter().lng)).toBeCloseTo(139.7, 1);
    await expect.poll(() => renderedBase(page)).toBeGreaterThan(0);
    await snap(page, info, 'world');
  });

  test('loads only the resorts in view, and shows a tappable dot per resort when zoomed out', async ({ page, context }, info) => {
    const asked = new Set<string>();
    page.on('request', (r) => {
      const id = /\/(?:data|status)\/([a-z0-9-]+)(?:\.json|\/(?:runs|lifts)\.geojson)$/.exec(new URL(r.url()).pathname)?.[1];
      if (id && id !== 'resorts') asked.add(id);
    });
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus());
    await page.goto('./');
    await mapReady(page);
    await expect.poll(() => rendered(page, ['me-dot'])).toBe(1);
    expect(asked).toContain(RESORT);
    expect(asked).not.toContain('kopaonik');
    expect(asked).not.toContain('whistler');

    // Panning to another resort by hand loads it, and the header follows.
    await page.evaluate(() => (window as any).skiable.map.jumpTo({ center: [20.81, 43.285], zoom: 13 }));
    await expect(page.locator('#resort-name')).toHaveText('Kopaonik');
    await expect.poll(() => rendered(page, ['run-line', 'run-area'])).toBeGreaterThan(0);
    expect(asked).toContain('kopaonik');
    await snap(page, info, 'kopaonik');

    // Zoomed out, no single resort is in view: dots instead of runs, and nothing more is loaded.
    const before = asked.size;
    await page.evaluate(() => (window as any).skiable.map.jumpTo({ center: [18, 45], zoom: 5 }));
    await expect(page.locator('#resort-name')).toHaveText('All resorts');
    await expect(page.locator('#fresh')).toHaveText('Zoom in for status');
    await expect.poll(() => rendered(page, ['resort-dot'])).toBeGreaterThan(3);
    expect(await rendered(page, ['run-line', 'run-area', 'lift-line'])).toBe(0);
    await page.locator('#refresh-btn').click();
    expect(asked.size).toBe(before);
    await snap(page, info, 'zoomed-out');

    // Tapping a dot goes there.
    const dot = await page.evaluate(() => {
      const p = (window as any).skiable.map.project([20.81, 43.285]);
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(dot.x, dot.y);
    await expect(page.locator('#resort-name')).toHaveText('Kopaonik');
    await expect.poll(() => rendered(page, ['run-line', 'run-area'])).toBeGreaterThan(0);

    await page.locator('#resort-btn').click();
    await page.locator('.resort-list li', { hasText: 'Schmittenhöhe' }).getByRole('button').click();
    await expect(page.locator('#resort-name')).toHaveText('Schmittenhöhe');
    await expect.poll(() => page.evaluate(() => (window as any).skiable.map.getZoom())).toBeCloseTo(13, 1);
  });

  test('says which resort in view failed to load, and loads it when the connection is back', async ({ page, context }) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus());
    let broken = true;
    await context.route('**/data/kopaonik/runs.geojson', (route) => (broken ? route.abort() : route.continue()));
    await page.goto('./');
    await mapReady(page);
    await expect.poll(() => rendered(page, ['me-dot'])).toBe(1);
    await expect(page.locator('#banners')).toBeEmpty();

    await page.evaluate(() => (window as any).skiable.map.jumpTo({ center: [20.81, 43.285], zoom: 13 }));
    await expect(page.locator('#banners')).toContainText('map data for Kopaonik');
    broken = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => rendered(page, ['run-line', 'run-area'])).toBeGreaterThan(0);
    await expect(page.locator('#banners')).not.toContainText('map data');
  });

  test('tapping a lift shows its name and status', async ({ page, context }, info) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus());
    await page.goto('./');
    await mapReady(page);
    const point = await page.evaluate(() => {
      const { map } = (window as any).skiable;
      for (const f of map.queryRenderedFeatures({ layers: ['lift-line'] })) {
        if (f.geometry.type !== 'LineString') continue;
        const c = f.geometry.coordinates;
        const p = map.project(c[Math.floor(c.length / 2)]);
        // Not under the header or a button, which would take the tap.
        if (document.elementFromPoint(p.x, p.y) === map.getCanvas()) return { x: p.x, y: p.y };
      }
    });
    expect(point).toBeTruthy();
    await page.mouse.click(point!.x, point!.y);
    await expect(page.locator('#sheet')).toBeVisible();
    await expect(page.locator('#sheet .status-chip')).toHaveText(/Open|Closed/);
    // The tapped lift (and its stations) is outlined, and only that lift.
    await expect.poll(() => rendered(page, ['lift-selected'])).toBeGreaterThan(0);
    expect(await rendered(page, ['run-selected'])).toBe(0);
    // Details leave the top half of the map visible, so a point scrubbed on a run's profile can be seen on it.
    const card = (await page.locator('#sheet .sheet-card').boundingBox())!;
    expect(card.y).toBeGreaterThanOrEqual(page.viewportSize()!.height / 2 - 1);
    await snap(page, info, 'details');

    // Tapping a run moves the outline to it.
    const run = await page.evaluate(() => {
      const { map } = (window as any).skiable;
      for (const f of map.queryRenderedFeatures({ layers: ['run-line'] })) {
        if (f.geometry.type !== 'LineString') continue;
        for (const c of f.geometry.coordinates) {
          const p = map.project(c);
          // Not under the header, a button or the sheet, and not where a lift would win the tap.
          if (document.elementFromPoint(p.x, p.y) !== map.getCanvas()) continue;
          const box = [[p.x - 30, p.y - 30], [p.x + 30, p.y + 30]];
          if (!map.queryRenderedFeatures(box, { layers: ['lift-casing', 'lift-station'] }).length) return { x: p.x, y: p.y };
        }
      }
    });
    expect(run).toBeTruthy();
    await page.mouse.click(run!.x, run!.y);
    await expect.poll(() => rendered(page, ['run-selected'])).toBeGreaterThan(0);
    expect(await rendered(page, ['lift-selected'])).toBe(0);

    // Closing the sheet clears it.
    await page.locator('#sheet .close').click();
    await expect.poll(() => rendered(page, ['run-selected', 'lift-selected', 'lift-station-selected'])).toBe(0);
  });

  test('shows when the lifts close, without restyling the map', async ({ page, context }, info) => {
    // 15:40 in Schmitten, 20 minutes before its lifts close.
    const now = Date.parse('2027-01-15T15:40:00+01:00');
    await page.clock.setFixedTime(now);
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus({ now, closedEvery: 0, hours: [{ opens: '08:30', closes: '16:00' }] }));
    await page.goto('./');
    await mapReady(page);

    await expect(page.locator('#fresh')).toContainText('Lifts close 16:00 · 20 min');
    await expect(page.locator('#banners')).not.toContainText('Last lifts close');
    // The extra line still fits a phone: big enough for gloves, not pushed under the banners.
    expect(await page.locator('#fresh').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
    const pill = (await page.locator('#fresh').boundingBox())!;
    expect(pill.y + pill.height).toBeLessThanOrEqual((await page.locator('#banners').boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await snap(page, info, 'closing-soon');

    const point = await page.evaluate(() => {
      const { map } = (window as any).skiable;
      // Clear of the header, banners and buttons that sit over the map.
      const { width, height } = map.getCanvas().getBoundingClientRect();
      const inside = (p: any) => p.x > 40 && p.x < width - 120 && p.y > 220 && p.y < height - 160;
      for (const f of map.queryRenderedFeatures({ layers: ['lift-line'] })) {
        if (f.geometry.type !== 'LineString') continue;
        const p = f.geometry.coordinates.map((c: any) => map.project(c)).find(inside);
        if (p) return { x: p.x, y: p.y };
      }
    });
    expect(point).toBeTruthy();
    await page.mouse.click(point!.x, point!.y);
    // Only the header and banners track the clock; the lift itself reads as any open lift.
    await expect(page.locator('#sheet .status-chip')).toHaveText('Open until 16:00');
    await expect(page.locator('#sheet .hours')).toHaveText('Hours today: 08:30–16:00 (resort-wide)');
    await snap(page, info, 'closing-details');

    // After closing, the pill shows the day's hours.
    await page.clock.setFixedTime(Date.parse('2027-01-15T17:30:00+01:00'));
    await page.reload();
    await mapReady(page);
    await expect(page.locator('#fresh')).toContainText('Lifts 08:30–16:00');
    await expect(page.locator('#banners')).not.toContainText('Last lifts');
  });

  test('the resort view splits runs and lifts into open, closed and unknown, and follows the status', async ({ page, context }, info) => {
    await skipIOSHint(page);
    let status = syntheticStatus({ closedEvery: 0 });
    await serveStatus(context, () => status);
    await page.goto('./');
    await mapReady(page);
    const button = page.locator('#resort-view-btn');
    await expect(button).toHaveText(/^\s*\d+ km open\s*\d+ lifts open\s*$/);
    expect(await page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return box('#menu-btn').right < box('#resort-view-btn').left && box('#resort-view-btn').right < box('#follow-btn').left;
    })).toBe(true);
    await button.click();
    const view = page.locator('.resort-view');
    await expect(page.locator('.sheet-head h2')).toHaveText('Schmittenhöhe');
    const allLifts = view.getByRole('row', { name: /^All lifts/ }).locator('strong');
    await expect(allLifts).toHaveText([/^\d+$/, '–', '–']);
    await snap(page, info, 'resort-view');

    // A refresh that comes back while the view is open changes its numbers.
    status = syntheticStatus({ closedEvery: 1 });
    await page.evaluate(() => document.getElementById('refresh-btn')!.click());
    await expect(allLifts).toHaveText(['–', /^\d+$/, '–']);
    await page.locator('#sheet .close').click();
    await expect(button).toHaveText(/^\s*0 km open\s*0 lifts open\s*$/);

    // No single resort in view: nothing to show.
    await page.evaluate(() => (window as any).skiable.map.jumpTo({ center: [18, 45], zoom: 5 }));
    await expect(button).toBeHidden();
  });

  test('the resort view shows everything as unknown when the status is unavailable', async ({ page, context }) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus({ ok: false }));
    await page.goto('./');
    await mapReady(page);
    await expect(page.locator('#resort-view-btn')).toHaveText(/km of runs/);
    await page.locator('#resort-view-btn').click();
    await expect(page.locator('.resort-view')).toContainText("The resort's website didn't answer");
    await expect(page.locator('.metrics .status-chip.unknown').first()).toBeVisible();
    await expect(page.locator('.metrics .status-chip.closed')).toHaveCount(0);
  });

  test('follow button centres the map on my position', async ({ page, context }, info) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus());
    await page.goto('./');
    await mapReady(page);
    await page.locator('#follow-btn').click();
    await expect(page.locator('#follow-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(async () => {
        const c = await page.evaluate(() => (window as any).skiable.map.getCenter());
        return Math.abs(c.lng - ON_THE_MOUNTAIN.longitude) + Math.abs(c.lat - ON_THE_MOUNTAIN.latitude);
      })
      .toBeLessThan(0.001);
    await expect.poll(() => page.evaluate(() => (window as any).skiable.map.getZoom())).toBeGreaterThanOrEqual(14.99);
    await snap(page, info, 'follow');
  });

  test('refresh button refetches status; nothing polls in the background', async ({ page, context }, info) => {
    await skipIOSHint(page);
    let current = syntheticStatus({ minutesOld: 45 });
    const status = await serveStatus(context, () => current);
    await page.goto('./');
    await mapReady(page);

    await expect(page.locator('#fresh')).toHaveClass(/\bwarn\b/);
    await expect(page.locator('#banners')).toBeEmpty();
    expect(await rendered(page, ['run-closed', 'run-area-closed', 'lift-closed'])).toBeGreaterThan(0);

    const before = status.count();
    await page.waitForTimeout(5_000);
    expect(status.count(), 'no polling while the app is idle').toBe(before);

    current = syntheticStatus({ minutesOld: 0, closedEvery: 0 });
    await page.locator('#refresh-btn').click();
    await expect(page.locator('#fresh')).toHaveText('Status updated just now');
    await expect(page.locator('#fresh')).toHaveClass(/\bok\b/);
    expect(status.count()).toBe(before + 1);
    await expect.poll(() => rendered(page, ['run-closed', 'run-area-closed', 'lift-closed'])).toBe(0);
    await snap(page, info, 'after-refresh');
  });

  test('says so when the resort status is unavailable', async ({ page, context }, info) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus({ ok: false }));
    await page.goto('./');
    await mapReady(page);
    await expect(page.locator('#fresh')).toHaveText('Status unavailable');
    expect(await page.locator('#fresh').evaluate((e) => getComputedStyle(e).color !== getComputedStyle(e).backgroundColor), 'pill text is visible').toBe(true);
    await expect(page.locator('#banners')).toContainText('unavailable');
    expect(await rendered(page, ['run-closed', 'run-area-closed', 'lift-closed'])).toBe(0);
    await snap(page, info, 'unavailable');
  });

  test('keeps drawing the last known status however old, and a failed refresh does not replace it', async ({ page, context }) => {
    await skipIOSHint(page);
    let current = syntheticStatus({ minutesOld: 2 * 24 * 60 });
    await serveStatus(context, () => current);
    await page.goto('./');
    await mapReady(page);
    await expect(page.locator('#fresh')).toHaveClass(/\bbad\b/);
    await expect(page.locator('#banners')).toBeEmpty();
    expect(await rendered(page, ['run-closed', 'run-area-closed', 'lift-closed'])).toBeGreaterThan(0);

    current = syntheticStatus({ ok: false });
    await page.locator('#refresh-btn').click();
    await expect(page.locator('#refresh-btn')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('#fresh')).not.toHaveText('Status unavailable');
    expect(await rendered(page, ['run-closed', 'run-area-closed', 'lift-closed'])).toBeGreaterThan(0);
  });

  test("keeps the last good status when the resort's website fails, with its age in the pill", async ({ page, context }) => {
    await skipIOSHint(page);
    await serveStatus(context, () => ({ ...syntheticStatus({ minutesOld: 90 }), error: 'HTTP 503', failed_at: new Date().toISOString() }));
    await page.goto('./');
    await mapReady(page);
    await expect(page.locator('#fresh')).toContainText('1 h');
    await expect(page.locator('#fresh')).toHaveClass(/\bwarn\b/);
    await expect(page.locator('#banners')).toBeEmpty();
    expect(await rendered(page, ['run-closed', 'run-area-closed', 'lift-closed'])).toBeGreaterThan(0);
  });

  test('is readable with gloves: big text and buttons, nothing overflowing', async ({ page, context }) => {
    await skipIOSHint(page);
    await serveStatus(context, () => syntheticStatus());
    await page.goto('./');
    await mapReady(page);
    const fontSize = await page.locator('#fresh').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);
    for (const id of ['#refresh-btn', '#follow-btn', '#menu-btn', '#resort-btn', '#resort-view-btn']) {
      const box = await page.locator(id).boundingBox();
      expect(box!.height, id).toBeGreaterThanOrEqual(48);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test('is installable: manifest, icons and an active service worker', async ({ page, browserName }) => {
  await skipIOSHint(page);
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await page.request.get(new URL(href!, page.url()).href)).json();
  expect(manifest).toMatchObject({ short_name: 'Skiable', display: 'standalone', start_url: './' });
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
  for (const icon of [...manifest.icons.map((i: { src: string }) => i.src), 'icons/apple-touch-icon.png']) {
    const res = await page.request.get(new URL(icon, page.url()).href);
    expect(res.status(), icon).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');

  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state))
    .toBe('activated');

  if (browserName === 'chromium') {
    // Chrome's own installability verdict (the check behind "Install app").
    const cdp = await page.context().newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    expect(installabilityErrors).toEqual([]);
  }
});

test('iPhone: explains Add to Home Screen once', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS-only hint');
  await page.goto('./');
  await expect(page.locator('#sheet')).toContainText('Add to Home Screen');
  await page.locator('#sheet .close').click();
  await page.reload();
  await page.waitForFunction(() => (window as any).skiable?.state.resort);
  await page.waitForTimeout(1_000);
  await expect(page.locator('#sheet')).toBeHidden();
});
