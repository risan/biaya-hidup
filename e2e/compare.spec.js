import { expect, test } from '@playwright/test';
import { parseCsv } from '../src/lib/csv.js';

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
  await expect(answer).toContainText(/Makanan.* di Surabaya daripada di Bandung\.|Harga makanan hampir sama/);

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

test('the difference is the one between the two numbers in the row', async ({ page }) => {
  await page.goto(`${COMPARE}?kota=31.71&dengan=33.74`);
  await expect(page.locator('#second')).toHaveValue('Semarang');

  for (const name of ['Upah minimum per bulan', 'Makanan sehat satu keluarga', 'Pertamax Turbo', 'Garis kemiskinan']) {
    const [one, other, difference] = (await rowOf(page, name).getByRole('cell').allInnerTexts()).slice(1);
    const [from, to] = [one, other].map((text) => Number(text.match(/Rp([\d.]+)/)[1].replaceAll('.', '')));
    const percent = Number(difference.replace(',', '.').replace('%', ''));

    expect(Math.abs(percent - (to / from - 1) * 100), name).toBeLessThan(0.06);
  }

  // Semarang has the lower minimum wage, and its own one.
  await expect(page.getByRole('status')).toContainText(/Upah minimum di Semarang sekitar \d+% lebih rendah\./);
  await expect(rowOf(page, 'Upah minimum per bulan')).toContainText('UMP DKI Jakarta');
  await expect(rowOf(page, 'Upah minimum per bulan')).toContainText('UMK');
});

test('a number that we do not have is no zero, and an unsure minimum wage gets no difference', async ({
  page,
  request,
}) => {
  const [all, cities] = await Promise.all(
    ['/csv/upah/layak.csv', '/csv/upah/kota.csv'].map(async (url) => parseCsv(await (await request.get(url)).text())),
  );
  const known = new Set(cities.map(({ code }) => code));
  // The cities of Jakarta cannot have a minimum wage of their own.
  const unknown = all.find(({ code }) => !known.has(code) && !code.startsWith('31.'));

  await page.goto(`${COMPARE}?kota=32.01&dengan=${unknown.code}`);
  await expect(page.locator('#first')).toHaveValue('Kab. Bogor');
  // BPS has no rent there.
  await expect(rowOf(page, 'Kontrak rumah').getByRole('cell').nth(1)).toHaveText('–');

  const wage = rowOf(page, 'Upah minimum per bulan').getByRole('cell');

  await expect(wage.nth(2)).toContainText('Mungkin ada upah minimum kota yang lebih tinggi.');
  await expect(wage.nth(3)).toBeEmpty();
  await expect(page.getByRole('status')).not.toContainText('Upah minimum');
});
