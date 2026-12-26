import { expect, test } from './fixtures.js';

test('a reader calculates the cost of electricity', async ({ page, request }) => {
  const [header, ...rows] = (await (await request.get('/csv/listrik/rumah.csv')).text()).trim().split('\n');
  const price = Number(rows.at(-1).split(',')[header.split(',').indexOf('2200')]);

  await page.goto('/listrik/');
  await page.getByLabel('Daya', { exact: true }).selectOption('2.200 VA');
  await page.getByLabel('Pemakaian per bulan').fill('1a50');
  await expect(page.getByLabel('Pemakaian per bulan')).toHaveValue('150');
  await expect(page.getByRole('status')).toContainText(`Rp${Math.round(150 * price).toLocaleString('id-ID')}`);
  await page.getByLabel('Pemakaian per bulan').fill('');
  await expect(page.getByRole('status')).toContainText('Rp0');
  await expect(page.locator('.tbl tbody tr')).toHaveCount(7);
  await page.locator('.lang-switch').getByRole('link', { name: 'EN' }).click();
  await expect(page.locator('.tbl')).toContainText('450 VA, subsidised');
});
