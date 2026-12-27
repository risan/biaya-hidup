import { parseCsv } from '../src/lib/csv.js';
import { expect, PHONE, test } from './fixtures.js';

const rowOf = (page, name) =>
  page.locator('.income-list > li').filter({ has: page.getByRole('button', { name: new RegExp(`^${name}`) }) });

test('a reader sees wages and spending by province, and the address keeps the choice', async ({ page, request }) => {
  const newest = parseCsv(await (await request.get('/csv/pendapatan/upah.csv')).text()).at(-1);
  const rows = page.locator('.income-list > li');

  await page.goto('/pendapatan/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(rows).toHaveCount(39);
  await expect(rows.first()).toContainText(/IndonesiaRp\d/);
  await expect(rowOf(page, 'Jawa Tengah')).toContainText(`Rp${Number(newest['33']).toLocaleString('id-ID')}`);
  await rowOf(page, 'Jawa Tengah').getByRole('button').click();
  await expect(rowOf(page, 'Jawa Tengah')).toContainText(/\d+% dari UMP \d{4}/);
  // The national tables have no wage by city.
  await expect(page.locator('.cities')).toHaveCount(0);
  await page.getByRole('button', { name: 'Pengeluaran', exact: true }).click();
  await expect(page).toHaveURL('/pendapatan/?wilayah=33&peta=pengeluaran');
  await page.reload();
  await expect(rowOf(page, 'Jawa Tengah')).toContainText(/\d+% untuk makanan/);
  await expect(rowOf(page, 'Jawa Tengah').locator('.years > li').first()).toContainText(/^20\d\d/);
});

test('a click on the map of the poverty line opens the city in its province', async ({ page }) => {
  await page.goto('/pendapatan/?peta=garis');
  await expect(page.locator('.income-list > li').first()).toContainText(/IndonesiaRp\d{3}\.\d{3}/);
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  const box = await page.locator('.map-canvas').boundingBox();

  // The borders arrive after the map. Kalimantan is in the middle of it.
  await expect(async () => {
    await page.mouse.click(box.x + box.width * 0.38, box.y + box.height * 0.43);
    await expect(page.locator('.income-list .is-selected')).toContainText('Kalimantan', { timeout: 500 });
  }).toPass();
  await expect(page).toHaveURL(/wilayah=6\d\.\d\d/);
  await expect(page.locator('.is-city')).toBeInViewport();
  // Only the list scrolls, not the page.
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('.is-city')).toContainText(/Rp\d{3}\.\d{3}\s*\d+,\d\d%/);
  // The map of the wages has no cities, but the province stays open.
  await page.getByRole('button', { name: 'Upah rata-rata', exact: true }).click();
  await expect(page.locator('.income-list .is-selected')).toContainText('Kalimantan');
});

test('a city that is far down in its province is in sight', async ({ page, request }) => {
  const newest = parseCsv(await (await request.get('/csv/pendapatan/garis-kemiskinan.csv')).text()).at(-1);
  const codes = Object.keys(newest)
    .filter((code) => code.startsWith('35.'))
    .toSorted((a, b) => newest[a] - newest[b]);

  for (const viewport of [{ width: 1280, height: 800 }, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(`/pendapatan/?peta=garis&wilayah=${codes[0]}`);
    await expect(page.locator('.is-city')).toBeInViewport({ ratio: 0.9 });
    await expect(page.locator('.cities tbody tr').last()).toHaveClass('is-city');
  }
});

test('the page of a city has its poverty line, and the wage of its province', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/kota/kab-sleman/');

  const rows = page.locator('.income-table tbody tr');

  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0)).toContainText(/Upah minimum, \d{4}Kab\. SlemanRp\d\.\d{3}\.\d{3}/);
  await expect(rows.nth(1)).toContainText(/Upah bersih rata-rata, \w+ \d{4}DI YogyakartaRp\d\.\d{3}\.\d{3}/);
  await expect(rows.nth(3)).toContainText(/Garis kemiskinan per orang, \d{4}Kab\. SlemanRp\d{3}\.\d{3}/);
  await page.locator('.income-table ~ .actions a').first().click();
  await expect(page).toHaveURL('/pendapatan/?peta=garis&wilayah=34.04');
  await expect(page.locator('.is-city')).toContainText('Kab. Sleman');
});

test('the share of poor people of the World Bank is next to that of BPS', async ({ page, request }) => {
  const newest = parseCsv(await (await request.get('/csv/pendapatan/bank-dunia.csv')).text()).at(-1);
  const share = `${Number(newest['usd_8.30']).toLocaleString('id-ID', { minimumFractionDigits: 2 })}%`;

  await page.goto('/');
  await expect(page.locator('main')).toContainText(new RegExp(`Di bawah garis Bank Dunia, ${newest.year}\\s*${share}`));
  await page.goto('/pendapatan/?peta=miskin&wilayah=00');
  await expect(page.locator('.map-panel')).toContainText(`${share} penduduk Indonesia hidup di bawah garis itu`);
  await expect(page.locator('.is-selected .years').last().locator('li').first()).toContainText(
    new RegExp(`${newest.year}\\s*${share}`),
  );
});
