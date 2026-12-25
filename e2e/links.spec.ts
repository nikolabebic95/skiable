import { expect, test, type Page } from '@playwright/test';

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
      expect(await remembered(page)).toBe(saved ?? null);

      await page.goto(`./?resort=kopaonik&at=${LIFT.lat},${LIFT.lng},${LIFT.zoom}`);
      await expectOpenedAt(page, LIFT);
      expect(await remembered(page)).toBe(saved ?? null);

      // The address is left alone, so reloading gives the same place.
      expect(new URL(page.url()).search).toBe(`?resort=kopaonik&at=${LIFT.lat},${LIFT.lng},${LIFT.zoom}`);
      await page.reload();
      await expectOpenedAt(page, LIFT);
      await expect(page.locator('#banners')).toBeEmpty();
    });
  }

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
    expectAt(await page.evaluate(() => ({ ...(window as any).skiable.map.getCenter(), zoom: (window as any).skiable.map.getZoom() })), view);
  }
});
