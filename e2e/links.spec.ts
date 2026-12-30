import { expect, test, type Page, type Route } from '@playwright/test';

// Links that open the map at a given place. Runs on a desktop screen as well as the two phones.

const HINTERTUX = { lat: 47.087, lng: 11.667, zoom: 13 };
const LIFT = { lat: 47.0959, lng: 11.6552, zoom: 15 };
const SCHMITTEN = { lat: 47.33, lng: 12.758, zoom: 13 };
/** Standing in Schmitten, far from where the links point. */
const POSITION = { latitude: 47.335, longitude: 12.745, accuracy: 12 };

type View = { lat: number; lng: number; zoom: number };

/** Remembers `saved` as the last resort, and records every view the map moves to and every GPS fix. */
async function prepare(page: Page, saved?: string): Promise<void> {
  await page.addInitScript((saved) => {
    const w = window as any;
    localStorage.setItem('skiable.iosHintShown', '1');
    if (saved && !localStorage.getItem('skiable.resort')) localStorage.setItem('skiable.resort', saved);
    w.views = [];
    w.fixes = 0;
    let app: any;
    Object.defineProperty(w, 'skiable', {
      get: () => app,
      set: (value) => {
        app = value;
        app.map.on('move', () => w.views.push({ ...app.map.getCenter(), zoom: app.map.getZoom() }));
      },
    });
    const watch = navigator.geolocation.watchPosition.bind(navigator.geolocation);
    navigator.geolocation.watchPosition = (ok, ...rest) =>
      watch((pos) => {
        ok(pos);
        w.fixes++;
      }, ...rest);
  }, saved);
}

const remembered = (page: Page) => page.evaluate(() => localStorage.getItem('skiable.resort'));

function expectAt(actual: View, expected: View): void {
  expect(actual.lat).toBeCloseTo(expected.lat, 3);
  expect(actual.lng).toBeCloseTo(expected.lng, 3);
  expect(actual.zoom).toBeCloseTo(expected.zoom, 1);
}

const mapView = (page: Page): Promise<View> => page.evaluate(() => ({ ...(window as any).skiable.map.getCenter(), zoom: (window as any).skiable.map.getZoom() }));

/** The address is `?at=` and nothing else, for `view` or else for wherever the map is now. */
async function expectAddress(page: Page, view?: View): Promise<void> {
  await expect(async () => {
    const at = /^\?at=(-?[\d.]+),(-?[\d.]+),([\d.]+)$/.exec(new URL(page.url()).search);
    expect(at, page.url()).not.toBeNull();
    const [lat, lng, zoom] = at!.slice(1).map(Number);
    const expected = view ?? (await mapView(page));
    expectAt({ lat, lng, zoom }, expected);
  }).toPass({ timeout: 10_000 });
}

/** The map went straight to `view`, and was still there after the GPS found the phone somewhere else. */
async function expectOpenedAt(page: Page, view: View): Promise<void> {
  await page.waitForFunction(() => (window as any).skiable?.state.runs && (window as any).fixes > 0);
  await page.waitForTimeout(1_000);
  const views: View[] = await page.evaluate(() => (window as any).views);
  expect(views.length).toBeGreaterThan(0);
  for (const v of views) expectAt(v, view);
}

test.describe('links', () => {
  test.use({ geolocation: POSITION, permissions: ['geolocation'], serviceWorkers: 'block' });

  for (const saved of [undefined, 'kopaonik']) {
    test(`open at a resort or a place, ${saved ? 'with another resort saved' : 'on first use'}`, async ({ page }) => {
      await prepare(page, saved);
      await page.goto('./?resort=hintertux');
      await expectOpenedAt(page, HINTERTUX);
      await expect(page.locator('#resort-name')).toHaveText('Hintertux Glacier');
      await expectAddress(page, HINTERTUX);
      expect(await remembered(page)).toBe(saved ?? null);

      await page.goto(`./?resort=kopaonik&at=${LIFT.lat},${LIFT.lng},${LIFT.zoom}`);
      await expectOpenedAt(page, LIFT);
      expect(await remembered(page)).toBe(saved ?? null);

      await expectAddress(page, LIFT);
      await page.reload();
      await expectOpenedAt(page, LIFT);
      await expect(page.locator('#banners')).toBeEmpty();
    });
  }

  test('the map opens at a link even when the stylesheet is slow', async ({ page }) => {
    // Safari may run the app before the stylesheet has arrived. The map must not be built at the wrong size then:
    // correcting that counts as a move, and before the resort list is there it's one at the wrong place.
    const slow = (ms: number) => async (route: Route) => {
      await new Promise((done) => setTimeout(done, ms));
      await route.continue();
    };
    await page.route('**/assets/*.css', slow(500));
    await page.route('**/data/resorts.json', slow(1_000));
    await prepare(page);
    await page.goto('./?resort=hintertux');
    await expectOpenedAt(page, HINTERTUX);
  });
  test('the address follows a pan, a zoom and a picked resort, and a reload opens the same view', async ({ page }) => {
    await prepare(page, 'schmitten');
    await page.goto('./');
    await expectOpenedAt(page, SCHMITTEN);
    await expectAddress(page, SCHMITTEN);

    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await page.mouse.move(width / 2 - 100, height / 2 - 80, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(() => !(window as any).skiable.map.isMoving());
    expect(Math.abs((await mapView(page)).lng - SCHMITTEN.lng)).toBeGreaterThan(0.005);
    await expectAddress(page);

    await page.evaluate(() => (window as any).skiable.map.zoomTo(14.4));
    await page.waitForFunction(() => !(window as any).skiable.map.isMoving());
    await expectAddress(page);
    const view = await mapView(page);
    expect(view.zoom).toBeCloseTo(14.4, 1);
    await page.reload();
    await expectOpenedAt(page, view);

    await page.locator('#resort-btn').click();
    await page.locator('.resort-list li', { hasText: 'Hintertux Glacier' }).getByRole('button').click();
    await expectAddress(page, HINTERTUX);
  });

  test('Back leaves the app, however much the map moved', async ({ page }) => {
    await prepare(page);
    await page.goto('./manifest.webmanifest');
    const before = page.url();
    await page.goto('./?resort=hintertux');
    await expectOpenedAt(page, HINTERTUX);
    for (const lng of [11.6, 11.62, 11.64]) {
      await page.evaluate((lng) => (window as any).skiable.map.jumpTo({ center: [lng, 47.1] }), lng);
      await expectAddress(page, { lat: 47.1, lng, zoom: HINTERTUX.zoom });
    }
    await page.goBack();
    expect(page.url()).toBe(before);
  });

  test('many quick moves cause no error, no new status requests, and end on the right address', async ({ page }) => {
    await prepare(page);
    await page.addInitScript(() => {
      const w = window as any;
      w.updates = 0;
      const replace = history.replaceState.bind(history);
      history.replaceState = (...args) => {
        w.updates++;
        replace(...args);
      };
    });
    const errors: Error[] = [];
    page.on('pageerror', (err) => errors.push(err));
    await page.goto('./?resort=hintertux');
    await expectOpenedAt(page, HINTERTUX);
    const requests: string[] = [];
    page.on('request', (req) => {
      if (new URL(req.url()).pathname.includes('/status/')) requests.push(req.url());
    });
    const { updates, seconds } = await page.evaluate(async () => {
      const w = window as any;
      w.updates = 0;
      const start = performance.now();
      for (let i = 1; i <= 150; i++) {
        w.skiable.map.jumpTo({ center: [11.66 + i / 10_000, 47.09] });
        await new Promise((done) => setTimeout(done, 10));
      }
      return { updates: w.updates, seconds: (performance.now() - start) / 1000 };
    });
    expect(updates).toBeGreaterThan(1);
    // Safari's limit is 100 in 30 seconds, or in 10 in newer versions. How long the moves take depends on the machine.
    expect(updates).toBeLessThanOrEqual(seconds * 2 + 2);
    await expectAddress(page, { lat: 47.09, lng: 11.675, zoom: HINTERTUX.zoom });
    expect(errors).toEqual([]);
    expect(requests).toEqual([]);
  });

  test('the installed iPhone app ignores the address it was installed from, but keeps the view on a reload', async ({ page, browserName }) => {
    test.skip(browserName !== 'webkit', 'only an iPhone may start there; elsewhere the manifest decides');
    await prepare(page, 'schmitten');
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await page.goto(`./?at=${LIFT.lat},${LIFT.lng},${LIFT.zoom}`);
    await expectOpenedAt(page, SCHMITTEN);
    await expectAddress(page, SCHMITTEN);
    await page.evaluate((v) => (window as any).skiable.map.jumpTo({ center: [v.lng, v.lat], zoom: v.zoom }), LIFT);
    await expectAddress(page, LIFT);
    await page.reload();
    await expectOpenedAt(page, LIFT);
  });

  test('picking a resort after opening a link remembers it, even the linked one', async ({ page }) => {
    await prepare(page, 'kopaonik');
    await page.goto('./?resort=hintertux');
    await expectOpenedAt(page, HINTERTUX);
    for (const [name, id] of [['Hintertux Glacier', 'hintertux'], ['Schmittenhöhe', 'schmitten']]) {
      await page.locator('#resort-btn').click();
      await page.locator('.resort-list li', { hasText: name }).getByRole('button').click();
      await expect(page.locator('#resort-name')).toHaveText(name);
      expect(await remembered(page)).toBe(id);
    }
  });

  test('moving on to another resort after opening a link remembers that one', async ({ page }) => {
    await prepare(page, 'kopaonik');
    await page.goto('./?resort=hintertux');
    await expectOpenedAt(page, HINTERTUX);
    await page.evaluate(([lng, lat]) => (window as any).skiable.map.jumpTo({ center: [lng, lat] }), [SCHMITTEN.lng, SCHMITTEN.lat]);
    await expect.poll(() => remembered(page)).toBe('schmitten');
  });

  for (const query of ['?resort=atlantis', '?at=47.087,11.667', '?at=147.087,11.667,14']) {
    test(`a broken link (${query}) opens the app normally and says so`, async ({ page }) => {
      await prepare(page, 'schmitten');
      await page.goto(`./${query}`);
      await expectOpenedAt(page, SCHMITTEN);
      await expect(page.locator('#banners')).toContainText('That link didn’t work');
      await expectAddress(page, SCHMITTEN);
      await page.locator('#banners button').click();
      await expect(page.locator('#banners')).toBeEmpty();
    });
  }

  test('"Share this view" shares or copies a link that opens the same view, also under /skiable/', async ({ page, context, isMobile }) => {
    // GitHub Pages serves the app from a folder.
    await context.route('**/skiable/**', async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace('/skiable/', '/') }) }));
    await prepare(page);
    await page.addInitScript(() => {
      const w = window as any;
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (data: ShareData) => void (w.shared = data.url) });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void (w.copied = text) } });
    });
    await page.goto('./skiable/?resort=hintertux');
    await expectOpenedAt(page, HINTERTUX);
    await page.evaluate((v) => (window as any).skiable.map.jumpTo({ center: [v.lng, v.lat], zoom: v.zoom }), LIFT);

    const share = async () => {
      await page.locator('#menu-btn').click();
      await page.getByRole('button', { name: 'Share this view' }).click();
    };
    await share();
    if (isMobile) {
      await expect.poll(() => page.evaluate(() => (window as any).shared)).toBeTruthy();
      expect(await page.evaluate(() => (window as any).copied)).toBeUndefined();
      // Without a share sheet the link is copied.
      await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: () => Promise.reject(new Error('unsupported')) }));
      await share();
    }
    await expect(page.locator('#toast')).toHaveText('Link copied');
    const { shared, copied } = await page.evaluate(() => ({ shared: (window as any).shared, copied: (window as any).copied }));
    if (isMobile) expect(shared).toBe(copied);
    expect(new URL(copied).pathname).toBe('/skiable/');
    await page.goto(copied);
    await expectOpenedAt(page, LIFT);
  });
});

test('links open offline after a single visit', async ({ page, context }) => {
  await prepare(page, 'schmitten');
  await page.goto('./');
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)).toBe('activated');
  await context.setOffline(true);
  for (const [query, view] of [['?resort=hintertux', HINTERTUX], [`?at=${LIFT.lat},${LIFT.lng},${LIFT.zoom}&fbclid=x`, LIFT]] as const) {
    await page.goto(`./${query}`);
    await expect(page.locator('#resort-name')).toHaveText('Hintertux Glacier');
    expectAt(await mapView(page), view);
  }
});
