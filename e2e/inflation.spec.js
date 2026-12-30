import { checkSelect, choose, expect, PHONE, test } from './fixtures.js';

const percent = (value) =>
  new Intl.NumberFormat('id-ID', { style: 'percent', minimumFractionDigits: 2 }).format(value / 100);
const row = (page, name) => page.locator('.food-list li').filter({ hasText: name });

test('a reader chooses a city and a group on the inflation map, and the address keeps both', async ({
  page,
  request,
}) => {
  const { indonesia, places } = await (await request.get('/api/inflasi/latest.json')).json();

  await page.goto('/inflasi/');
  await expect(page.locator('.map-legend')).toBeVisible();
  await expect(row(page, 'Semua barang dan jasa')).toContainText(percent(indonesia.yearly));
  await page.locator('#place').click();
  await page.locator('#place').pressSequentially('bandung');
  await page.getByRole('option', { name: 'Bandung', exact: true }).click();
  await row(page, 'Transportasi').getByRole('button').click();
  await expect(page).toHaveURL('/inflasi/?kota=32.73&kelompok=transportasi');
  await page.reload();
  await expect(page.locator('#place')).toHaveValue('Bandung');
  await expect(page.locator('.map-card')).toHaveText('Transportasi');
  await expect(row(page, 'Transportasi')).toContainText(percent(places['32.73'].groups.transportasi));
  await expect(page.getByRole('link', { name: 'Biaya hidup di Bandung' })).toHaveAttribute('href', '/kota/bandung/');
});

test('inflation that does not load can be tried again', async ({ page }) => {
  await page.route('**/api/inflasi/latest.json', (route) => route.abort());
  await page.goto('/inflasi/');
  await expect(page.getByRole('alert')).toContainText('Data tidak dapat dimuat.');
  await page.unroute('**/api/inflasi/latest.json');
  await page.getByRole('button', { name: 'Coba lagi' }).click();
  await expect(page.locator('.map-legend')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('an old link to the food map still opens it, with its choices', async ({ page }) => {
  await page.goto('/en/?pangan=telur-ayam&kota=32.73');
  await expect(page).toHaveURL('/en/pangan/?pangan=telur-ayam&kota=32.73');
  await expect(page.locator('#place')).toHaveValue('Bandung');
});

test('the start page leads to the page of a city', async ({ page }) => {
  await page.goto('/');
  await page.locator('#place').click();
  await page.locator('#place').pressSequentially('asmat');
  await page.getByRole('option', { name: 'Kab. Asmat' }).click();
  await expect(page).toHaveURL('/kota/kab-asmat/');
  // BPS has no number for this regency, so the page has the one of its province.
  await expect(page.locator('main')).toContainText('Di provinsi Papua Selatan, inflasinya');
});

test('a city can be chosen again when its page did not open', async ({ page }) => {
  let asked = 0;

  await page.route('**/kota/kab-asmat/', (route) => {
    asked += 1;

    // With this answer, the browser stays on the page.
    return route.fulfill({ status: 204 });
  });
  await page.goto('/');

  for (const count of [1, 2]) {
    await page.locator('#place').click();
    await page.locator('#place').pressSequentially('asmat');
    await page.getByRole('option', { name: 'Kab. Asmat' }).click();
    await expect.poll(() => asked).toBe(count);
  }
});

test('the calculator follows the amount and the year', async ({ page }) => {
  await page.goto('/');
  await page.locator('#amount').scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island[ssr]').filter({ has: page.locator('#amount') })).toHaveCount(0);

  const result = page.locator('.calculator-result strong');
  const rupiah = async () => Number((await result.textContent()).replace(/\D/g, ''));
  const first = await rupiah();

  await page.locator('#amount').fill('200000');
  await expect(page.locator('#amount')).toHaveValue('200.000');
  expect(Math.abs((await rupiah()) / first - 2)).toBeLessThan(0.02);
  await page.locator('#amount').fill('abc');
  await expect(page.locator('#amount')).toHaveValue('');
  await expect(result).toHaveText('Rp0');
  await page.locator('#amount').fill('1000');
  await choose(page.locator('#since'), '2026');
  expect(await rupiah()).toBeGreaterThan(1000);
  expect(await rupiah()).toBeLessThan(1200);
});

test('the chart of a city shows its inflation beside that of the country', async ({ page }) => {
  await page.goto('/kota/jakarta-selatan/');
  await expect(page.locator('main')).toContainText('satu angka untuk seluruh Jakarta');
  await page.locator('#inflasi-food').scrollIntoViewIfNeeded();
  await choose(page.locator('#inflasi-food'), 'Dalam 1 bulan');

  const chart = page.locator('.chart-card').filter({ has: page.locator('#inflasi-food') });

  await expect(chart.locator('canvas')).toBeVisible();
  await expect(chart.locator('.chart-legend')).toContainText('Jakarta');
  await chart.locator('.u-over').hover();
  await expect(chart.locator('.tip-row')).toHaveCount(2);
  await expect(chart.locator('.tip-row').last()).toContainText('%');
});

test('a phone shows the inflation of a city and of the country side by side', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/kota/bandung/');
  await page.getByRole('heading', { name: 'Inflasi', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.locator('.inflation-grid').getByRole('columnheader', { name: 'Indonesia' })).toBeInViewport({
    ratio: 1,
  });
});

test('a long list works with the keyboard and with a click of a screen reader', async ({ page }) => {
  await page.goto('/');
  await checkSelect(page.locator('#since'), 'pada Januari');
});
