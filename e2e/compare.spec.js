import { parseCsv } from '../src/lib/csv.js';
import { expect, test, useEarly } from './fixtures.js';

const COMPARE = '/kota/bandingkan/';
const rowOf = (page, name) => page.getByRole('row').filter({ hasText: name });

async function choose(page, id, name) {
  await page.locator(id).fill(name);
  await page.getByRole('option', { name, exact: true }).click();
}

test('a reader compares two cities, and the address keeps them', async ({ page, request }) => {
  const [contract] = parseCsv(await (await request.get('/csv/sewa.csv')).text()).slice(-2);
  const answer = page.getByRole('status');

  await page.goto('/kota/bandung/');
  await page.getByRole('link', { name: 'Bandingkan dengan kota lain' }).click();
  await expect(page).toHaveURL(`${COMPARE}?kota=32.73`);
  await expect(page.locator('#first')).toHaveValue('Bandung');
  await expect(page.locator('#second')).toHaveValue('Surabaya');

  await choose(page, '#second', 'Medan');
  await expect(page).toHaveURL(`${COMPARE}?kota=32.73&dengan=12.71`);
  await expect(page.getByRole('columnheader', { name: 'Medan' })).toBeVisible();

  const rent = rowOf(page, 'Kontrak rumah').getByRole('cell');

  await expect(rent.nth(1)).toHaveText(`Rp${Number(contract['32.73']).toLocaleString('id-ID')}`);
  await expect(rent.nth(2)).toHaveText(`Rp${Number(contract['12.71']).toLocaleString('id-ID')}`);
  // The houses are not the same, so a difference would mislead.
  await expect(rent.nth(3)).toBeEmpty();

  await choose(page, '#second', 'Bandung');
  await expect(answer).toHaveText('Pilih dua tempat yang berbeda.');
  await page.goto(`${COMPARE}?kota=35.78`);
  await expect(page.locator('#second')).toHaveValue('Jakarta Pusat');
});

// "+11,6%" is 11.6.
const percentIn = (text) => Number(text.replace(',', '.').replace('%', ''));
const FOOD = /Makanan yang sama sekitar (\d+)% lebih (mahal|murah) di (.+) daripada di (.+?)\./;
const WAGE = /Upah minimum di (.+) sekitar (\d+)% lebih (tinggi|rendah)\./;

// New data comes each day, and a new year can take a difference away, so this reads what the page shows.
for (const [first, second] of [
  ['31.71', '33.74'],
  ['32.73', '12.71'],
  ['91.71', '35.78'],
]) {
  test(`the differences and the text of ${first} and ${second} follow from the numbers`, async ({ page }) => {
    await page.goto(`${COMPARE}?kota=${first}&dengan=${second}`);
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    const rows = await page
      .locator('tbody tr:not(.group)')
      .evaluateAll((items) => items.map((item) => [...item.cells].map((cell) => cell.innerText.trim())));
    const differences = rows.filter(([, , , difference]) => difference);

    expect(differences.length).toBeGreaterThan(5);

    for (const [name, one, other, difference] of differences) {
      const [from, to] = [one, other].map((text) => Number(text.match(/Rp([\d.]+)/)[1].replaceAll('.', '')));

      expect(Math.abs(percentIn(difference) - (to / from - 1) * 100), name).toBeLessThan(0.06);
    }

    const answer = await page.getByRole('status').innerText();
    const shown = (start) => rows.find(([name]) => name.startsWith(start))[3];
    const [food, wage] = [shown('Makanan sehat'), shown('Upah minimum')];
    const [, foodShare, foodWord] = answer.match(FOOD) ?? [];
    const [, , wageShare, wageWord] = answer.match(WAGE) ?? [];

    if (foodShare) {
      expect(Math.abs(Math.abs(percentIn(food)) - foodShare)).toBeLessThanOrEqual(0.56);
      expect(foodWord).toBe(percentIn(food) > 0 ? 'mahal' : 'murah');
    } else {
      expect(answer).toContain(food ? 'Harga makanan hampir sama' : 'Kami tidak punya cukup harga');
    }

    if (wageShare) {
      expect(Math.abs(Math.abs(percentIn(wage)) - wageShare)).toBeLessThanOrEqual(0.56);
      expect(wageWord).toBe(percentIn(wage) > 0 ? 'tinggi' : 'rendah');
    } else {
      expect(answer.includes('Upah minimumnya hampir sama')).toBe(wage !== '');
    }
  });
}

test('two places of one province, without all numbers, say what is not known', async ({ page }) => {
  await page.goto(`${COMPARE}?kota=32.73&dengan=32.01`);
  await expect(page.locator('#second')).toHaveValue('Kab. Bogor');

  // BPS has this only for the province, so it is no comparison of the two places.
  const wage = rowOf(page, 'Upah bersih rata-rata').getByRole('cell');

  await expect(wage.nth(2)).toContainText('Jawa Barat');
  await expect(wage.nth(3)).toBeEmpty();
  // BPS has no rent there.
  await expect(rowOf(page, 'Kontrak rumah').getByRole('cell').nth(2)).toHaveText('–');

  // Pertamina has one LPG price for Maluku, which is that of Ambon.
  await page.goto(`${COMPARE}?kota=81.72`);
  await expect(page.locator('#first')).toHaveValue('Tual');
  await expect(rowOf(page, 'LPG 12 kg').getByRole('cell').nth(1)).toContainText('Maluku (Ambon)');
});

test('a food without enough prices of the city gets no difference', async ({ page, request }) => {
  const rows = parseCsv(await (await request.get('/csv/upah/layak.csv')).text());
  const { code, own_prices: own } = rows.toSorted((a, b) => a.own_prices - b.own_prices)[0];

  test.skip(Number(own) > 5, 'All places have most of their prices');
  await page.goto(`${COMPARE}?kota=${code}`);

  const food = rowOf(page, 'Makanan sehat satu keluarga').getByRole('cell');

  await expect(food.nth(1)).toContainText(`${own} dari 11 harga dari tempat ini`);
  await expect(food.nth(3)).toBeEmpty();
  await expect(page.getByRole('status')).toContainText('Kami tidak punya cukup harga');
});

test('a part of the name in the box, typed before the scripts start, is searched', async ({ page }) => {
  await useEarly(page, COMPARE, /\/_astro\/CityComparison[^/]*\.js$/, () => page.locator('#first').fill('Jakarta'));
  await expect(page.locator('#first')).toHaveValue('Jakarta');
  await page.getByRole('option', { name: 'Jakarta Selatan' }).click();
  await expect(page).toHaveURL(`${COMPARE}?kota=31.74`);
  await expect(page.locator('#second')).toHaveValue('Surabaya');

  // A comparison always needs two cities.
  await page.locator('#second').click();
  await expect(page.getByRole('option').first()).toBeVisible();
  await expect(page.getByRole('option', { name: 'Semua kota' })).toHaveCount(0);
  await expect(page.locator('.combo-clear')).toHaveCount(0);
});
