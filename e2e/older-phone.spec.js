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
  await page.locator('#place').fill('bandung');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toContainText('Bandung');
});

for (const [home, more, names] of [
  ['/', 'Lainnya', ['Pendapatan', 'BBM', 'Listrik']],
  ['/en/', 'More', ['Income', 'Fuel', 'Power']],
]) {
  test(`the menu of a phone has every page on ${home}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto(home);

    const button = page.locator('.tab-more summary');
    const links = page.locator('.tab-more a');

    await expect(page.locator('.tab-bar > a')).toHaveCount(4);
    await expect(button).toHaveText(more);
    await expect(links.first()).toBeHidden();
    await button.click();
    await expect(links).toHaveText(names);
    await expect(links.first()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(links.first()).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await page.locator('h1').first().click();
    await expect(links.first()).toBeHidden();

    await button.click();
    await page.getByRole('link', { name: names[2] }).last().click();
    await expect(page).toHaveURL(new RegExp(`${home}listrik/$`));
    await expect(page.locator('.tab-more summary')).toHaveClass(/is-current/);
    await expect(page.locator('.tab-more [aria-current="page"]')).toHaveText(names[2]);
  });
}
