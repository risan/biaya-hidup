import { parseCsv } from '../src/lib/csv.js';
import { expect, test, useEarly } from './fixtures.js';

const COMPARE = '/kota/bandingkan/';
const rowOf = (page, name) => page.getByRole('row').filter({ hasText: name });

async function search(page, id, name) {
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

  await search(page, '#second', 'Medan');
  await expect(page).toHaveURL(`${COMPARE}?kota=32.73&dengan=12.71`);
  await expect(page.getByRole('columnheader', { name: 'Medan' })).toBeVisible();

  const rent = rowOf(page, 'Kontrak rumah').getByRole('cell');

  await expect(rent.nth(1)).toHaveText(`Rp${Number(contract['32.73']).toLocaleString('id-ID')}`);
  await expect(rent.nth(2)).toHaveText(`Rp${Number(contract['12.71']).toLocaleString('id-ID')}`);
  // The houses are not the same, so a difference would mislead.
  await expect(rent.nth(3)).toBeEmpty();

  // Neither are the schools, the rides and the customers of the water companies.
  for (const name of ['SD swasta', 'Angkutan kota 2', 'Air PDAM']) {
    const cells = rowOf(page, name).getByRole('cell');

    await expect(cells.nth(1)).toContainText('Rp');
    await expect(cells.nth(2)).toContainText('Rp');
    await expect(cells.nth(3)).toBeEmpty();
  }

  await search(page, '#second', 'Bandung');
  await expect(answer).toHaveText('Pilih dua tempat yang berbeda.');
  await page.goto(`${COMPARE}?kota=35.78`);
  await expect(page.locator('#second')).toHaveValue('Jakarta Pusat');
});

const TEXTS = {
  id: {
    prefix: '',
    food: /Makanan yang sama sekitar (?<share>\d+)% lebih (?<word>\S+) di (?<second>.+) daripada di (?<first>.+?)\.( |$)/,
    wage: /Upah minimum di (?<second>.+) sekitar (?<share>\d+)% lebih (?<word>\S+)\.$/,
    more: ['mahal', 'tinggi'],
    same: ['Harga makanan hampir sama', 'Upah minimumnya hampir sama'],
    unsure: 'Kami tidak membandingkan makanannya',
    rows: ['Makanan sehat', 'Upah minimum'],
    // "Rp1.500" is 1500, and "+11,6%" is 11.6.
    numberIn: (text) =>
      Number(
        text
          .match(/[-+]?[\d.,]+/)[0]
          .replaceAll('.', '')
          .replace(',', '.'),
      ),
  },
  en: {
    prefix: '/en',
    food: /The same food costs about (?<share>\d+)% (?<word>\S+) in (?<second>.+) than in (?<first>.+?)\.( |$)/,
    wage: /The minimum wage in (?<second>.+) is about (?<share>\d+)% (?<word>\S+)\.$/,
    more: ['more', 'higher'],
    same: ['Food costs almost the same', 'The minimum wage is almost the same'],
    unsure: 'We do not compare the food',
    rows: ['Healthy food', 'Minimum wage'],
    numberIn: (text) => Number(text.match(/[-+]?[\d.,]+/)[0].replaceAll(',', '')),
  },
};

// New data comes each day, and a new year can take a difference away, so this reads what the page shows.
for (const [locale, first, second] of [
  ['id', '31.71', '33.74'],
  ['id', '32.73', '12.71'],
  ['en', '91.71', '35.78'],
  ['en', '35.78', '91.71'],
]) {
  test(`the differences and the ${locale} text of ${first} and ${second} follow from the numbers`, async ({ page }) => {
    const { prefix, numberIn, unsure, ...texts } = TEXTS[locale];

    await page.goto(`${prefix}${COMPARE}?kota=${first}&dengan=${second}`);
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

    const names = {
      first: await page.locator('#first').inputValue(),
      second: await page.locator('#second').inputValue(),
    };
    const rows = await page
      .locator('tbody tr:not(.group)')
      .evaluateAll((items) => items.map((item) => [...item.cells].map((cell) => cell.innerText.trim())));
    const differences = rows.filter(([, , , difference]) => difference);

    expect(differences.length).toBeGreaterThan(5);

    for (const [name, one, other, difference] of differences) {
      expect(Math.abs(numberIn(difference) - (numberIn(other) / numberIn(one) - 1) * 100), name).toBeLessThan(0.06);
    }

    const answer = await page.getByRole('status').innerText();

    for (const [index, sentence] of [texts.food, texts.wage].entries()) {
      const difference = rows.find(([name]) => name.startsWith(texts.rows[index]))[3];
      const found = answer.match(sentence)?.groups;

      if (found) {
        expect(names).toMatchObject(index ? { second: found.second } : { first: found.first, second: found.second });
        expect(Math.abs(Math.abs(numberIn(difference)) - found.share)).toBeLessThanOrEqual(0.56);
        expect(found.word === texts.more[index]).toBe(numberIn(difference) > 0);
      } else {
        expect(answer.includes(texts.same[index])).toBe(difference !== '');
      }
    }

    expect(answer.includes(unsure)).toBe(rows.find(([name]) => name.startsWith(texts.rows[0]))[3] === '');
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
  await page.goto(`${COMPARE}?kota=81.72&dengan=81.71`);
  await expect(page.locator('#first')).toHaveValue('Tual');

  const gas = rowOf(page, 'LPG 12 kg').getByRole('cell');

  await expect(gas.nth(1)).toContainText('Maluku (Ambon)');
  await expect(gas.nth(3)).toBeEmpty();
});

test('the page says why there is no price, and has the same prices as the page of a city', async ({ page }) => {
  // Today, neither is sold in Manokwari. A price that comes later is fine too, but a dash says that we do not know.
  await page.goto(`${COMPARE}?kota=92.02`);
  await expect(page.locator('#first')).toHaveValue('Kab. Manokwari');
  await expect(rowOf(page, 'LPG 12 kg').getByRole('cell').nth(1)).toHaveText(/^Tidak ada harga Pertamina\s*$|^Rp/);
  await expect(rowOf(page, 'Pertamax Green 95').getByRole('cell').nth(1)).toHaveText(/^Tidak dijual\s*$|^Rp/);

  await page.goto(`${COMPARE}?kota=12.71`);
  await expect(page.locator('#first')).toHaveValue('Medan');

  const price = await rowOf(page, 'Daging sapi paha belakang').getByRole('cell').nth(1).innerText();

  await page.goto('/kota/medan/');
  await expect(rowOf(page, 'Daging sapi paha belakang').first()).toContainText(price);
});

test('food with too many prices of the province gets no difference', async ({ page, request }) => {
  const rows = parseCsv(await (await request.get('/csv/upah/layak.csv')).text());
  const { code } = rows.toSorted((a, b) => a.own_prices - b.own_prices)[0];

  await page.goto(`${COMPARE}?kota=${code}`);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  const food = rowOf(page, 'Makanan sehat satu keluarga').getByRole('cell');
  const share = Number((await food.nth(1).innerText()).match(/(\d+)% biayanya memakai harga provinsi/)?.[1] ?? 0);

  test.skip(share <= 20, 'All places have most of their prices');
  await expect(food.nth(3)).toBeEmpty();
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
  await expect(page.locator('.picker-clear')).toHaveCount(0);
});
