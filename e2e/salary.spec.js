import { parseCsv } from '../src/lib/csv.js';
import { expect, test, useEarly } from './fixtures.js';

const rupiah = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;
const readCsv = async (request, file) => parseCsv(await (await request.get(`/csv/${file}.csv`)).text());
const answerOf = (page) => page.locator('.salary .answer');

test('a reader sees if a salary is enough for a family in a city', async ({ page, request }) => {
  const need = Number((await readCsv(request, 'upah/layak')).find(({ code }) => code === '32.73').family_need);
  const [contract] = (await readCsv(request, 'sewa')).slice(-2);
  const answer = answerOf(page);

  await page.goto('/kota/bandung/');
  await page.getByRole('link', { name: 'Cukupkah gajimu?' }).first().click();
  await expect(page).toHaveURL('/gaji/?kota=32.73');
  await expect(page.locator('#place')).toHaveValue('Bandung');

  await page.locator('#salary').fill(String(need - 1_000_000));
  await expect(answer).toContainText('Belum cukup');
  await expect(answer).toContainText(`${rupiah(1_000_000)} lebih rendah`);
  await expect(answer).toContainText(`2 orang dewasa dan 2 anak di Bandung, yaitu sekitar ${rupiah(need)}`);
  await page.locator('#salary').fill(String(need));
  await expect(answer).toContainText('Hampir sama');
  await page.locator('#salary').fill(String(need * 2));
  await expect(answer).toContainText(`${rupiah(need)} lebih tinggi`);

  // Two earners with the minimum wage are not twice as rich as one.
  await expect(page.locator('main')).toContainText('Upah minimum adalah untuk satu orang yang bekerja');
  await expect(page.locator('main')).toContainText('Di kota besar kebutuhannya bisa lebih tinggi');

  // The rows of the table add up.
  const cells = page.locator('.tbl').first().locator('tbody tr');
  const numberIn = async (row) =>
    Number((await cells.nth(row).getByRole('cell').nth(1).innerText()).replace(/\D/g, ''));
  const [food, afterFood, rent, afterRent] = await Promise.all([0, 1, 2, 3].map(numberIn));

  expect(rent).toBe(Number(contract['32.73']));
  expect(afterFood).toBe(need * 2 - food);
  expect(afterRent).toBe(afterFood - rent);

  // A smaller family needs less. The salary is private, so it is not in the address.
  await page.locator('#children').selectOption('0');
  await expect(answer).toContainText('kebutuhan 2 orang dewasa di Bandung');
  await expect(page).toHaveURL('/gaji/?kota=32.73');
});

test('a salary below the cost of food, no salary, and a place without rent say so', async ({ page }) => {
  const table = page.locator('.tbl').first();

  await page.goto('/gaji/?kota=32.01');
  await expect(page.locator('#place')).toHaveValue('Kab. Bogor');
  await expect(table).toContainText('BPS tidak punya harga sewa di sini');
  await expect(page.getByRole('row').filter({ hasText: 'SD swasta' })).toContainText('Tidak ada harga');
  await page.locator('#salary').fill('1000');
  await expect(table).toContainText('Tidak cukup');
  await page.locator('#salary').fill('');
  await expect(answerOf(page)).toHaveText('Tulis gaji per bulan untuk melihat apakah cukup.');
  await expect(page.locator('main')).not.toContainText(/NaN|∞/);
});

test('a salary and a family that are there before the scripts start stay', async ({ page }) => {
  await useEarly(page, '/en/gaji/', /\/_astro\/SalaryCalculator[^/]*\.js$/, async () => {
    await page.locator('#salary').fill('90000000');
    await page.locator('#adults').selectOption('1');
    await page.locator('#children').selectOption('1');
  });
  await expect(page.locator('#salary')).toHaveValue('90,000,000');
  await expect(answerOf(page)).toContainText('Enough, by our estimate.');
  await expect(answerOf(page)).toContainText('the need of 1 adult and 1 child in');
});

test('an amount can be pasted with cents, and changed in the middle', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/gaji/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  const box = page.locator('#salary');

  // Another first digit.
  await box.press('Home');
  await box.press('Delete');
  await box.pressSequentially('7');
  await expect(box).toHaveValue('7.000.000');

  // The cursor stays where the reader types, also when a dot moves.
  await box.pressSequentially('25');
  await expect(box).toHaveValue('725.000.000');

  await page.evaluate(() => navigator.clipboard.writeText('Rp6.500.000,00'));
  await box.selectText();
  await box.press('Control+v');
  await expect(box).toHaveValue('6.500.000');

  // A zero in front goes away at the end.
  await box.press('Home');
  await box.press('Delete');
  await box.press('Delete');
  await expect(box).toHaveValue('00.000');
  await box.blur();
  await expect(box).toHaveValue('0');
});
