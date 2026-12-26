import { expect, test } from './fixtures.js';

test('a reader opens a province in the list, and the address keeps it', async ({ page, request }) => {
  const { provinces } = await (await request.get('/api/upah/provinsi.json')).json();
  const row = page.locator('.wage-list > li').filter({ hasText: 'Jawa Timur' });

  await page.goto('/upah/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.locator('.wage-list > li')).toHaveCount(38);
  await expect(page.locator('.wage-list > li').first()).toContainText('DKI Jakarta');
  await expect(row).toContainText(`Rp${Math.round(provinces['35'].wage).toLocaleString('id-ID')}`);
  await row.getByRole('button').click();
  await expect(page).toHaveURL('/upah/?provinsi=35');
  await expect(row.locator('.buys')).toContainText(/Beras medium\s*\d+ kg/);
  await page.reload();
  // The province is far down in the list.
  await expect(row.locator('.years > li').first()).toBeInViewport();
  await expect(row.locator('.years > li')).toHaveCount(Object.keys(provinces['35'].history).length);
  await row.getByRole('button').click();
  await expect(page).toHaveURL('/upah/');
});

test('a click on the map opens the province', async ({ page }) => {
  await page.goto('/upah/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  const box = await page.locator('.map-canvas').boundingBox();

  // The borders arrive after the map. Kalimantan is in the middle of it.
  await expect(async () => {
    await page.mouse.click(box.x + box.width * 0.38, box.y + box.height * 0.43);
    await expect(page.locator('.wage-list .is-selected')).toContainText('Kalimantan', { timeout: 500 });
  }).toPass();
  await expect(page).toHaveURL(/provinsi=6\d/);
});

test('the page of a city has the wage of its province, and says that a city can have a higher one', async ({
  page,
}) => {
  await page.goto('/kota/surabaya/');
  await expect(page.locator('main')).toContainText('(UMP) Jawa Timur tahun');
  await expect(page.locator('main')).toContainText('Situs ini belum punya angka UMK.');
  await page.goto('/kota/jakarta-selatan/');
  await expect(page.locator('main')).toContainText('Upah ini berlaku di seluruh Jakarta.');
});
