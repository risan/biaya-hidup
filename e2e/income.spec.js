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

test('a reader sees the unemployed and the index of a city, with their history and in its province', async ({
  page,
  request,
}) => {
  const newest = async (file) => parseCsv(await (await request.get(`/csv/pendapatan/${file}.csv`)).text()).at(-1);
  const unemployment = await newest('pengangguran');
  const hdi = await newest('ipm');
  const text = (value) => Number(value).toLocaleString('id-ID', { minimumFractionDigits: 2 });

  await page.goto('/pendapatan/?peta=pengangguran&wilayah=34.04');
  await expect(page.locator('.map-legend')).toContainText('Makin rendah, makin baik.');
  await expect(page.locator('.is-city')).toContainText(
    `Kab. Sleman${text(unemployment['34.04'])}%${text(hdi['34.04'])}`,
  );
  // The history of the city comes before that of its province.
  await expect(page.locator('.is-selected .group-title')).toHaveText([
    'Kota dan kabupaten',
    'Riwayat: Pengangguran, Kab. Sleman',
    'Riwayat: Pengangguran, DI Yogyakarta',
  ]);
  await expect(page.locator('.is-selected .years').first().locator('li').first()).toContainText(
    new RegExp(`${unemployment.date}${text(unemployment['34.04'])}%`),
  );
  await expect(rowOf(page, 'DI Yogyakarta').getByRole('button').locator('.change')).toHaveCount(0);

  await page.getByRole('button', { name: 'IPM', exact: true }).click();
  await expect(page).toHaveURL('/pendapatan/?peta=ipm&wilayah=34.04');
  await expect(page.locator('.map-legend')).toContainText('Makin tinggi, makin baik.');
  await expect(rowOf(page, 'DI Yogyakarta').getByRole('button')).toContainText(text(hdi['34']));
  await expect(page.locator('.is-selected .years').first().locator('li').first()).toContainText(
    `${hdi.date}${text(hdi['34.04'])}`,
  );

  // All six choices of the map are in sight on a wide screen.
  for (const width of [800, 1100]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.getByRole('button', { name: 'Garis kemiskinan', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'IPM', exact: true })).toBeInViewport({ ratio: 1 });
  }
});

test('the tip of the map and the head of the cities say of which period each number is', async ({ page, request }) => {
  const newest = async (file) => parseCsv(await (await request.get(`/csv/pendapatan/${file}.csv`)).text()).at(-1);
  const unemployment = `Pengangguran, Agu ${(await newest('pengangguran')).date}`;
  const hdi = `IPM ${(await newest('ipm')).date}`;

  await page.goto('/pendapatan/?peta=pengangguran&wilayah=34.04');
  await expect(page.locator('.cities thead')).toContainText(`${unemployment}${hdi}`);
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  const box = await page.locator('.map-canvas').boundingBox();

  // The borders arrive after the map. Kalimantan is in the middle of it.
  await expect(async () => {
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.43);
    await page.mouse.move(box.x + box.width * 0.38, box.y + box.height * 0.43);
    await expect(page.locator('.map-tip')).toContainText(
      new RegExp(`${unemployment}\\d+,\\d\\d%${hdi}: \\d\\d,\\d\\d`),
      {
        timeout: 500,
      },
    );
  }).toPass();
});

test('a place without a number says so in the list and in the legend, and not 0', async ({ page }) => {
  await page.goto('/pendapatan/?peta=pengangguran');
  await expect(page.locator('.map-legend')).toBeVisible();
  await expect(page.locator('.map-legend .no-data')).toHaveCount(0);

  // BPS has all the newest numbers, so one is taken out of the page.
  await page.route('**/pendapatan/?peta=*', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(&quot;kab-sleman&quot;.*?&quot;unemployment&quot;:\[0,)[\d.]+\]/,
      '$1null]',
    );

    await route.fulfill({ response, body });
  });
  await page.goto('/pendapatan/?peta=pengangguran&wilayah=34.04');
  await expect(page.locator('.map-legend .no-data')).toHaveText('tidak ada data');
  await expect(page.locator('.is-city td').first()).toHaveText('–');
});

const LANGUAGES = [
  {
    prefix: '',
    august: 'Agu',
    split: 'Sebelum pemekaran: wilayah lebih luas',
    since: 'BPS punya angka provinsi baru ini sejak',
    definition: 'Persentase angkatan kerja berumur 15 tahun ke atas yang menganggur.',
    levels: '60 sampai di bawah 70 sedang, 70 sampai di bawah 80 tinggi',
    decimal: ',',
  },
  {
    prefix: '/en',
    august: 'Aug',
    split: 'Before the split: a larger area',
    since: 'BPS has numbers for this new province since',
    definition: 'The percentage of the labour force aged 15 or older that is unemployed.',
    levels: '60 to below 70 medium, 70 to below 80 high',
    decimal: '.',
  },
];

for (const { prefix, august, split, since, definition, levels, decimal } of LANGUAGES) {
  const percent = (value) => `${value.replace('.', decimal)}%`;

  test(`a phone shows the split of Papua and the numbers that BPS does not have, ${prefix || '/id'}`, async ({
    page,
  }) => {
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

    await page.setViewportSize({ width: 360, height: 780 });

    // Papua and West Papua: the year in which the area changed is not the same for both numbers.
    for (const province of ['91', '92']) {
      for (const [measure, smaller, larger] of [
        ['pengangguran', `${august} 2024`, `${august} 2023`],
        ['ipm', '2022', '2021'],
      ]) {
        await page.goto(`${prefix}/pendapatan/?peta=${measure}&wilayah=${province}`);
        await expect(page.locator('.maplibregl-canvas')).toBeVisible();
        await expect(page.locator('.is-selected .larger-area')).toHaveText(split);
        await expect(page.locator('.is-selected .years li:has(+ .larger-area)')).toContainText(smaller);
        await expect(page.locator('.is-selected .larger-area + li')).toContainText(larger);
        expect(await fits()).toBe(true);

        // The list cuts off what is too wide, so the page alone does not show it.
        const table = await page.locator('.is-selected .cities').boundingBox();

        expect(table.x + table.width).toBeLessThanOrEqual(360);
      }
    }

    await page.goto(`${prefix}/pendapatan/?peta=ipm&wilayah=93`);
    await expect(page.locator('.is-selected')).toContainText(`${since} 2022.`);
    await expect(page.locator('.is-selected .larger-area')).toHaveCount(0);

    for (const [slug, province] of [
      ['jayapura', '91'],
      ['kab-manokwari', '92'],
    ]) {
      await page.goto(`${prefix}/kota/${slug}/`);
      // Only the column of the province has the line, so that the history of the city stays in one piece.
      await expect(page.locator('.work tr.larger-area td'), province).toHaveText([
        '',
        '',
        split,
        '',
        '',
        '',
        split,
        '',
      ]);
      await expect(page.locator('.work tr:has(+ .larger-area) th')).toHaveText([`${august} 2024`, '2022']);
      await expect(page.locator('.work .larger-area + tr th')).toHaveText([`${august} 2023`, '2021']);
      expect(await fits()).toBe(true);
    }

    // A real 0 is a number, and a number that BPS does not have is not.
    await page.goto(`${prefix}/kota/kab-puncak/`);

    const cells = (time) =>
      page.locator('.work table').first().locator('tbody tr').filter({ hasText: time }).locator('td');

    await expect(cells(`${august} 2024`)).toHaveText([percent('0.00'), percent('2.75'), percent('4.91')]);
    await expect(cells(`${august} 2023`)).toHaveText([percent('0.24'), '–', percent('5.32')]);
    await expect(page.locator('.work')).toContainText(`${since} 2024.`);
    await expect(page.locator('.work')).toContainText(`${since} 2022.`);
    await expect(page.locator('.work')).toContainText(definition);
    expect(await fits()).toBe(true);
    await page.goto(`${prefix}/kota/kab-lombok-utara/`);
    await expect(cells(`${august} 2018`)).toHaveText(['–', percent('3.58'), percent('5.30')]);

    // The longest name of a city, in a table that scrolls by itself when it is too wide.
    await page.goto(`${prefix}/kota/padangsidimpuan/`);
    await page.evaluate(() => document.fonts.ready);

    for (const table of await page.locator('.work .table-scroll').all()) {
      expect(await table.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
    }

    await page.goto(`${prefix}/sources/`);
    await expect(page.locator('.method')).toContainText(definition);
    await expect(page.locator('.method')).toContainText(levels);
  });
}

test('the page of a city has its unemployed and its index, by year', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/kota/kab-sleman/');
  await expect(page.locator('.work')).toContainText('Di daerah kecil, angkanya bisa banyak naik turun');

  const tables = page.locator('.work table');

  await expect(tables).toHaveCount(2);
  await expect(tables.first().locator('thead')).toContainText('Kab. SlemanDI YogyakartaIndonesia');
  await expect(tables.first().locator('tbody tr').last()).toContainText('Agu 20184,41%3,37%5,30%');
  await expect(tables.last().locator('tbody tr').last()).toContainText(/^2020\d\d,\d\d\d\d,\d\d72,81$/);
  await page.locator('.work .actions a').last().click();
  await expect(page).toHaveURL('/pendapatan/?peta=ipm&wilayah=34.04');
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
