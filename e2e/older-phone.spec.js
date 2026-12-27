import { expect, PHONE, test } from './fixtures.js';

test('the pages work on a phone without the newest functions', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.addInitScript(() => {
    delete Map.groupBy;
    delete Array.prototype.toSorted;
    delete Array.prototype.toReversed;
  });

  // An error on one of these pages fails the test.
  for (const path of [
    '/',
    '/upah/',
    '/pendapatan/',
    '/inflasi/',
    '/kota/bandingkan/',
    '/upah/layak/',
    '/sewa/',
    '/harga/bawang-merah/',
    '/kota/bandung/',
    '/gaji/',
    '/bbm/',
    '/listrik/',
  ]) {
    expect((await page.goto(path)).status(), path).toBe(200);

    await expect(page.locator('astro-island'), path).not.toHaveCount(0);

    // Some parts start when the reader scrolls to them.
    for (const island of await page.locator('astro-island').all()) {
      await island.locator('> *').first().scrollIntoViewIfNeeded();
      await expect(island, path).not.toHaveAttribute('ssr');
    }
  }

  await page.goto('/pangan/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.locator('.combo-pick').first().fill('bandung');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toContainText('Bandung');
});
