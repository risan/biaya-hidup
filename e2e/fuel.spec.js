import { parseCsv } from '../src/lib/csv.js';
import { expect, test } from './fixtures.js';

test('a reader chooses a fuel and a province, and the address keeps them', async ({ page, request }) => {
  const { regions } = await (await request.get('/api/bbm/latest.json')).json();
  const rupiah = (price) => `Rp${price.toLocaleString('id-ID')}`;
  const pertamax = page.locator('.fuel-list > li').filter({ hasText: /^Pertamax\s*Rp/ });

  await page.goto('/bbm/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(pertamax).toContainText(rupiah(regions['31'].prices.pertamax));
  await page.getByLabel('Provinsi atau kota').selectOption('Kota Batam');
  await expect(pertamax).toContainText(rupiah(regions['21.71'].prices.pertamax));
  await pertamax.getByRole('button').click();
  await expect(page).toHaveURL('/bbm/?wilayah=21.71&bbm=pertamax');
  await page.reload();
  await expect(page.locator('.map-card')).toContainText('Pertamax');
  await expect(page.getByRole('heading', { name: 'Riwayat Pertamax: Kota Batam' })).toBeVisible();
  await expect(page.locator('.periods > li').first()).toContainText(/– (sekarang|\d+ \w+ \d{4})/);
  await expect(page.locator('.periods > li').last()).toContainText('3 Mar 2022');
  // Bali had this fuel before.
  await page.goto('/bbm/?bbm=pertamax-green-95&wilayah=51');
  await expect(page.locator('.periods > li').first()).toContainText('Tidak dijual');
  await expect(page.locator('.periods > li').nth(1)).toContainText('tidak ada data');
});

test('the stations of other companies are next to those of Pertamina', async ({ page, request }) => {
  const { regions } = await (await request.get('/api/bbm/latest.json')).json();
  const row = page.locator('.stations tbody tr').filter({ hasText: 'RON 92' });

  await page.goto('/bbm/');
  await page.getByRole('link', { name: 'Bandingkan dengan Shell, BP, dan Vivo' }).click();
  await expect(page).toHaveURL('/bbm/spbu/');
  await expect(page.locator('.stations thead th')).toHaveText(['Jenis', 'Pertamina', 'Shell', 'BP', 'Vivo']);
  await expect(row).toContainText(`Rp${regions['31'].prices.pertamax.toLocaleString('id-ID')}`);

  const [header, ...rows] = (await (await request.get('/csv/bbm/spbu.csv')).text()).trim().split('\n');
  const bp = rows.findLast((line) => line.startsWith('bp,')).split(',')[header.split(',').indexOf('ron92')];

  await expect(row.locator('td').nth(2)).toContainText(bp ? `Rp${Number(bp).toLocaleString('id-ID')}` : '–');
});

test('a click on the map chooses the province, without WebGL the list still works', async ({ page }) => {
  await page.goto('/bbm/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  const box = await page.locator('.map-canvas').boundingBox();

  // The borders arrive after the map. Kalimantan is in the middle of it.
  await expect(async () => {
    await page.mouse.click(box.x + box.width * 0.38, box.y + box.height * 0.43);
    await expect(page).toHaveURL(/wilayah=6\d/, { timeout: 500 });
  }).toPass();

  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/bbm/?bbm=pertamax-turbo&wilayah=81');
  await page.locator('.lang-switch').getByRole('link', { name: 'EN' }).click();
  await expect(page).toHaveURL('/en/bbm/?bbm=pertamax-turbo&wilayah=81');
  await expect(page.locator('.map-message')).toBeVisible();
  await expect(page.locator('.fuel-list .is-selected')).toContainText('Not sold');
});

test('the page of a city and the start page have the fuel prices', async ({ page }) => {
  await page.goto('/kota/batam/');
  await expect(page.locator('main')).toContainText('SPBU Pertamina di Kota Batam');
  await page.goto('/kota/bandung/');
  await expect(page.locator('main')).toContainText('SPBU Pertamina di Jawa Barat');
  await expect(page.locator('.fuels').filter({ hasText: 'Pertalite' })).toContainText(/Pertalite\s*Rp\d/);
  await page.goto('/');
  await page.getByRole('link', { name: 'Lihat peta harga BBM' }).click();
  await expect(page).toHaveURL('/bbm/');
});

test('the LPG prices are in a table, and on the page of a city', async ({ page, request }) => {
  const newest = parseCsv(await (await request.get('/csv/bbm/lpg.csv')).text()).at(-2);
  const price = `Rp${Number(newest['21.71']).toLocaleString('id-ID')}`;
  const places = { 53: 'kupang', 76: 'mamuju' };
  const without = Object.keys(places).find((code) => !newest[code]);

  await page.goto('/bbm/');
  await page.getByRole('link', { name: 'Harga LPG di semua provinsi' }).click();
  await expect(page).toHaveURL('/bbm/lpg/');
  await expect(page.locator('.lpg tbody tr').filter({ hasText: 'Kota Batam' })).toContainText(price);
  await page.goto('/kota/batam/');
  await expect(page.locator('main')).toContainText(`di Kota Batam: ${price} untuk tabung 5,5 kg`);

  if (without) {
    await page.goto(`/kota/${places[without]}/`);
    await expect(page.locator('main')).toContainText('tidak punya harga LPG Bright Gas');
  }
});
