import { choose, expect, test } from './fixtures.js';

test('a reader calculates the cost of electricity', async ({ page, request }) => {
  const [header, ...rows] = (await (await request.get('/csv/listrik/rumah.csv')).text()).trim().split('\n');
  // The next prices can be there before they start.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const price = Number(rows.findLast((row) => row.slice(0, 10) <= today).split(',')[header.split(',').indexOf('2200')]);

  await page.goto('/listrik/');
  await choose(page.getByLabel('Daya', { exact: true }), '2.200 VA');
  await page.getByLabel('Pemakaian per bulan').fill('1a50');
  await expect(page.getByLabel('Pemakaian per bulan')).toHaveValue('150');
  await expect(page.getByRole('status')).toContainText(`Rp${Math.round(150 * price).toLocaleString('id-ID')}`);
  await expect(page.locator('.lowest')).toHaveCount(0);
  await page.getByLabel('Pemakaian per bulan').fill('');
  await expect(page.locator('.lowest')).toContainText('paling sedikit Rp');
  await expect(page.getByRole('status')).toContainText('Rp0');
  await expect(page.locator('.tbl tbody tr')).toHaveCount(7);
  await page.locator('.lang-switch').getByRole('link', { name: 'EN' }).click();
  await expect(page.locator('.tbl')).toContainText('450 VA, subsidised');
});
