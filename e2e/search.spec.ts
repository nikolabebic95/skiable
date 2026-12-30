import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('skiable.iosHintShown', '1');
    localStorage.setItem('skiable.resort', 'schmitten');
  });
  // The local index may be older than the search names.
  await page.route('**/data/resorts.json*', async (route) => {
    const response = await route.fetch();
    const index = await response.json();
    for (const r of index.resorts) r.search_names = r.id === 'kopaonik' ? ['Suvo Rudište'] : undefined;
    await route.fulfill({ response, json: index });
  });
  await page.goto('./');
  await expect(page.locator('#resort-name')).toHaveText('Schmittenhöhe');
  await page.locator('#resort-btn').click();
});

test('finds a resort by another name, says so, and goes there', async ({ page }) => {
  const field = page.getByRole('searchbox', { name: 'Search for a resort' });
  await field.fill('suvo rudiste');
  await expect(page.locator('.resort-list li')).toHaveCount(1);
  await expect(page.locator('.resort-list li')).toContainText('Matches “Suvo Rudište”');
  await expect(page.getByRole('status').filter({ hasText: '1 resort found' })).toBeAttached();
  await page.locator('.resort-list').getByRole('button', { name: 'Kopaonik' }).click();
  await expect(page.locator('#sheet')).toBeHidden();
  await expect(page.locator('#resort-name')).toHaveText('Kopaonik');
  expect(await page.evaluate(() => localStorage.getItem('skiable.resort'))).toBe('kopaonik');
});

test('says when nothing is found, and clearing brings the whole list back', async ({ page }) => {
  const rows = page.locator('.resort-list li');
  const all = await rows.count();
  const field = page.getByRole('searchbox', { name: 'Search for a resort' });
  await field.fill('atlantis');
  await expect(rows).toHaveCount(0);
  await expect(page.getByText('No resort found for “atlantis”')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(rows).toHaveCount(all);
  await expect(field).toBeFocused();
});

test('works from the keyboard', async ({ page }) => {
  const field = page.getByRole('searchbox', { name: 'Search for a resort' });
  await field.fill('kopa');
  await field.press('ArrowDown');
  await expect(page.locator('.resort-list button').first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(field).toHaveValue('');
  await field.fill('kopa');
  await page.keyboard.press('Enter');
  await expect(page.locator('#resort-name')).toHaveText('Kopaonik');
});

test('keeps the results above the on-screen keyboard', async ({ page }) => {
  await page.evaluate(() => {
    const view = window.visualViewport!;
    const height = view.height / 2;
    Object.defineProperty(view, 'height', { configurable: true, get: () => height });
    view.dispatchEvent(new Event('resize'));
  });
  await page.getByRole('searchbox', { name: 'Search for a resort' }).fill('a');
  const visible = await page.evaluate(() => window.visualViewport!.height);
  const card = (await page.locator('.sheet-card').boundingBox())!;
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y + card.height).toBeLessThanOrEqual(visible + 1);
  const first = (await page.locator('.resort-list button').first().boundingBox())!;
  expect(first.y + first.height).toBeLessThanOrEqual(visible + 1);
});
