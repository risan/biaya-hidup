import { PHONE, expect, test } from './fixtures.js';

// The tests never reach the base map, so they also prove that the map works without it.
const foodRow = (page, name) => page.locator('.food-list li').filter({ hasText: name });
const chartOf = (page, folder) =>
  page
    .locator('.chart-card')
    .filter({ has: page.locator(`#${folder}-food`) })
    .locator('canvas');
const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('a reader chooses a city and a food, and the address keeps the choice', async ({ page }) => {
  await page.goto('/pangan/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.locator('.map-legend')).toBeVisible();

  const price = foodRow(page, 'Telur ayam ras').locator('.food-price');
  const average = await price.textContent();

  await page.locator('#place').click();
  await page.locator('#place').pressSequentially('nabire');
  await page.getByRole('option', { name: 'Kab. Nabire' }).click();
  await expect(price).not.toHaveText(average);
  await foodRow(page, 'Telur ayam ras').getByRole('button').click();
  await page.getByRole('button', { name: 'Perubahan', exact: true }).click();
  await expect(page).toHaveURL(/pangan=telur-ayam/);
  await expect(page).toHaveURL(/kota=94\.\d\d/);

  const inCity = await price.textContent();

  await page.reload();
  await expect(price).toHaveText(inCity);
  await expect(page.locator('.map-card')).toContainText('Telur ayam ras');
  await expect(page.locator('.map-legend')).toContainText('Perubahan dalam 1 bulan');
  await page.locator('#place').click();
  await page.getByRole('option', { name: 'Semua kota' }).click();
  await expect(price).toHaveText(average);
  await expect(page).not.toHaveURL(/kota=/);
});

// Opens a page, and uses it before its scripts start, as on a slow phone.
async function useEarly(page, path, script, use) {
  let start;
  const held = new Promise((resolve) => {
    start = resolve;
  });

  await page.route(script, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(path, { waitUntil: 'commit' });
  await use();
  await expect(page.locator('astro-island[ssr]')).not.toHaveCount(0);
  start();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

test('words typed before the scripts start are searched', async ({ page }) => {
  await useEarly(page, '/pangan/', /\/_astro\/PriceExplorer[^/]*\.js$/, async () => {
    await page.locator('#place').click();
    await page.locator('#place').press('Home');
    await page.locator('#place').press('ArrowRight');
    await page.locator('#place').pressSequentially('nabire');
  });
  await expect(page.locator('#place')).toHaveValue('nabire');
  await page.getByRole('option', { name: 'Kab. Nabire' }).click();
  await expect(page).toHaveURL(/kota=94\.\d\d/);
});

test('words typed after a click that came before the scripts are searched', async ({ page }) => {
  await useEarly(page, '/pangan/', /\/_astro\/PriceExplorer[^/]*\.js$/, () => page.locator('#place').click());
  await page.locator('#place').pressSequentially('nabire');
  await expect(page.locator('#place')).toHaveValue('nabire');
  await expect(page.getByRole('option', { name: 'Kab. Nabire' })).toBeVisible();
});

test('a city that the browser restores with the address stays chosen', async ({ page }) => {
  await useEarly(page, '/pangan/?kota=32.73', /\/_astro\/PriceExplorer[^/]*\.js$/, () =>
    page.locator('#place').fill('Bandung'),
  );
  await expect(page.locator('.map-legend')).toBeVisible();
  await expect(page.locator('#place')).toHaveValue('Bandung');
  await expect(page.getByRole('option')).toHaveCount(0);
});

test('choices made before the scripts start stay in the chart', async ({ page }) => {
  const chart = /\/_astro\/PriceChart[^/]*\.js$/;

  await useEarly(page, '/harga/bawang-merah/', chart, () => page.locator('#cities-city').selectOption('bandung'));
  await expect(page.locator('#cities-city')).toHaveValue('bandung');
  await expect(page.locator('.chart-legend')).toContainText('Bandung');
});

test('a chart downloads each file once, and an error goes away with the next choice', async ({ page }) => {
  const asked = [];

  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await page.route('**/api/cities/medan.json', (route) => route.abort());
  await useEarly(page, '/harga/bawang-merah/', /\/_astro\/PriceChart[^/]*\.js$/, () =>
    page.locator('#cities-city').selectOption('bandung'),
  );
  await expect(page.locator('.chart-box canvas')).toBeVisible();
  expect(asked.filter((path) => path.startsWith('/api/cities/')).sort()).toEqual([
    '/api/cities/bandung.json',
    '/api/cities/indonesia.json',
  ]);
  await page.locator('#cities-city').selectOption('medan');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.locator('#cities-city').selectOption('bandung');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.chart-box canvas')).toBeVisible();
});

test('a click on a dot of the map chooses that city', async ({ page }) => {
  await page.goto('/pangan/');
  await expect(page.locator('.map-legend')).toBeVisible();

  const box = await page.locator('.maplibregl-canvas').boundingBox();
  const tip = page.locator('.map-tip');
  let point = null;

  // The dots of Java are on a line below the middle of the map.
  await expect(async () => {
    for (let x = 0.25; x < 0.45; x += 0.01) {
      for (const y of [0.58, 0.6, 0.62]) {
        point = [box.x + box.width * x, box.y + box.height * y];
        await page.mouse.move(...point);

        if (await tip.isVisible()) {
          return;
        }
      }
    }

    throw new Error('No city is under the pointer yet.');
  }).toPass();

  const [name] = (await tip.locator('span').first().textContent()).split(',');

  await page.mouse.click(...point);
  await expect(page.locator('#place')).toHaveValue(name);
});

test('an unknown choice in the address shows the start page', async ({ page }) => {
  await page.goto('/pangan/?pangan=emas&kota=99.99&periode=abad&peta=x');
  await expect(page.locator('#place')).toHaveValue('Semua kota (rata-rata)');
  await expect(page.locator('.map-legend')).toContainText('Rupiah per kg');
});

test('the prices work without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/pangan/?kota=32.73');
  await expect(page.locator('.map-message')).toBeVisible();
  await expect(page.locator('#place')).toHaveValue('Bandung');
  await expect(foodRow(page, 'Bawang putih').locator('.food-price')).toContainText('Rp');
});

test('a failed download can be tried again', async ({ page }) => {
  await page.route('**/api/latest.json', (route) => route.abort());
  await page.goto('/pangan/');
  await expect(page.getByRole('alert')).toContainText('Data tidak dapat dimuat.');
  await page.unroute('**/api/latest.json');
  await page.getByRole('button', { name: 'Coba lagi' }).click();
  await expect(page.locator('.map-legend')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the chart of a food compares the average with a city', async ({ page }) => {
  await page.goto('/en/harga/bawang-merah/');
  await expect(page.locator('.chart-box canvas')).toBeVisible();
  await page.getByLabel('Compare with').selectOption('bandung');
  await expect(page.locator('.chart-legend')).toContainText('Bandung');

  const box = await page.locator('.chart-box').boundingBox();

  await expect(async () => {
    await page.mouse.move(box.x + box.width / 2, box.y + 100);
    await page.mouse.move(box.x + box.width / 2 + 5, box.y + 100);
    await expect(page.locator('.chart-tip')).toContainText(/Bandung\s*Rp[\d,]+/, { timeout: 500 });
  }).toPass();
});

test('the chart joins two files by day when one is from an older version of the site', async ({ page }) => {
  await page.route('**/api/cities/bandung.json', async (route) => {
    const response = await route.fetch();
    const file = await response.json();

    // The older file has no prices of the last 100 days, and ends with a price that no other file has.
    const foods = Object.fromEntries(
      Object.entries(file.foods).map(([id, prices]) => [id, [...prices.slice(0, -101), 987_650]]),
    );

    await route.fulfill({ response, json: { dates: file.dates.slice(0, -100), foods } });
  });
  await page.goto('/harga/bawang-merah/');
  await page.getByLabel('Bandingkan dengan').selectOption('bandung');
  await expect(page.locator('.chart-legend')).toContainText('Bandung');

  const box = await page.locator('.chart-box .u-over').boundingBox();
  const tip = page.locator('.chart-tip');

  // 100 survey days are about 40% of a year.
  await page.mouse.move(box.x + box.width * 0.9, box.y + 100);
  await expect(tip).toContainText(/Bandung\s*–/);
  await page.mouse.move(box.x + box.width * 0.3, box.y + 100);
  await expect(tip).toContainText(/Bandung\s*Rp/);
});

test('the language switch keeps the page', async ({ page }) => {
  await page.goto('/kota/bandung/');
  await page.getByTitle('English').click();
  await expect(page).toHaveURL('/en/kota/bandung/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The cost of living in Bandung');
});

test('a city has the price of each food', async ({ page }) => {
  await page.goto('/kota/bandung/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Biaya hidup di Bandung');
  expect(await page.locator('.tbl tbody tr').count()).toBeGreaterThan(15);
  // A chart starts when the reader scrolls to it.
  await page.locator('#cities-food').scrollIntoViewIfNeeded();
  await page.locator('#cities-food').selectOption('gula-lokal');
  await expect(chartOf(page, 'cities')).toBeVisible();
});

test('the comparison has the survey beside the shop', async ({ page }) => {
  await page.goto('/pangan/');
  await page.locator('main').getByRole('link', { name: 'Harga survei dan harga toko online' }).click();
  await expect(page).toHaveURL('/perbandingan/');

  const cells = page.locator('.tbl tbody tr').filter({ hasText: 'Bawang merah' }).getByRole('cell');

  await expect(cells.nth(1)).toHaveText(/^Rp[\d.]+$/);
  await expect(cells.nth(2)).toHaveText(/^Rp[\d.]+$|^Tidak tersedia$/);
  await expect(cells.nth(3)).toHaveText(/^[+-]?[\d,]+%$|^–$/);
  await expect(cells.nth(4)).toContainText('Bawang Merah 1 kg');
});

test('no page is wider than a small phone', async ({ page }) => {
  await page.setViewportSize({ ...PHONE, width: 320 });

  for (const path of [
    '/',
    '/pangan/',
    '/inflasi/',
    '/upah/?provinsi=35',
    '/upah/layak/?kota=31.71',
    '/pendapatan/?peta=miskin&wilayah=35.78',
    '/sewa/?kota=31',
    '/bbm/?bbm=pertamax',
    '/bbm/spbu/',
    '/bbm/lpg/',
    '/en/listrik/',
    '/harga/minyak-kemasan-1/',
    '/kota/',
    '/kota/kab-polewali-mandar/',
    '/kota/jakarta-selatan/',
    '/kota/bandingkan/?kota=71.09&dengan=75.71',
    '/en/kota/bandingkan/',
    '/perbandingan/',
    '/download/',
    '/en/sources/',
  ]) {
    await page.goto(path);
    expect(await overflow(page), path).toBe(0);
  }
});

test('the menu fits next to the other controls at every width', async ({ page }) => {
  for (const path of ['/kota/', '/en/kota/']) {
    await page.goto(path);

    for (const width of [720, 800, 900, 959, 960, 1000, 1399, 1400]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await overflow(page), `${path} ${width}`).toBe(0);
    }
  }
});

test('the survey of the ministry has prices in more regions, and the address keeps it', async ({ page }) => {
  await page.goto('/pangan/?pangan=daging-sapi-1&kota=32.73');
  await expect(page.locator('#place')).toHaveValue('Bandung');
  await page.getByRole('button', { name: 'Kemendag', exact: true }).click();
  // The same food and city, from the other survey.
  await expect(page.locator('.map-card')).toContainText('Daging sapi paha belakang');
  await expect(page.locator('#place')).toHaveValue('Bandung');
  await expect(page).toHaveURL(/survei=kemendag/);
  await page.locator('#place').click();
  await page.locator('#place').pressSequentially('asmat');
  await page.getByRole('option', { name: 'Kab. Asmat' }).click();
  await foodRow(page, 'Minyakita').getByRole('button').click();
  await expect(page.locator('.map-legend')).toContainText('Rupiah per liter');

  const price = foodRow(page, 'Minyakita').locator('.food-price');

  await expect(price).toContainText('Rp');

  const before = await price.textContent();

  await page.reload();
  await expect(page.locator('#place')).toHaveValue('Kab. Asmat');
  await expect(price).toHaveText(before);
  // Bank Indonesia has no prices there.
  await page.getByRole('button', { name: 'Bank Indonesia', exact: true }).click();
  await expect(page.locator('#place')).toHaveValue('Semua kota (rata-rata)');
  await expect(page).not.toHaveURL(/survei=|kota=/);
});

test('a click on a regency of the map chooses it, and its tip says since when the price is the same', async ({
  page,
}) => {
  await page.goto('/pangan/?survei=kemendag');
  await expect(page.locator('.map-legend')).toBeVisible();

  const box = await page.locator('.maplibregl-canvas').boundingBox();
  const tip = page.locator('.map-tip');
  // In the middle of Kalimantan.
  let point = null;

  await expect(async () => {
    for (let x = 0.34; x < 0.5; x += 0.02) {
      point = [box.x + box.width * x, box.y + box.height * 0.44];
      await page.mouse.move(...point);

      if (await tip.isVisible()) {
        return;
      }
    }

    throw new Error('No regency is under the pointer yet.');
  }).toPass();
  await expect(tip).toContainText('Harga sama sejak');

  const [name] = (await tip.locator('span').first().textContent()).split(',');

  await page.mouse.click(...point);
  await expect(page.locator('#place')).toHaveValue(name);
});

test('the page of a city has a table and a chart for each survey', async ({ page }) => {
  await page.goto('/en/kota/bandung/');
  await expect(page.getByRole('heading', { level: 3, name: 'Survey' })).toHaveText([
    'Survey of Bank Indonesia',
    'Survey of the Ministry of Trade',
  ]);
  await expect(page.getByRole('columnheader', { name: 'Against BI' })).toBeVisible();

  for (const folder of ['cities', 'kemendag']) {
    await page.locator(`#${folder}-food`).scrollIntoViewIfNeeded();
    await page.locator(`#${folder}-food`).selectOption('telur-ayam');
    await expect(chartOf(page, folder)).toBeVisible();
  }

  await page.goto('/en/kota/kab-asmat/');
  await expect(page.getByRole('heading', { level: 3, name: 'Survey' })).toHaveText(['Survey of the Ministry of Trade']);
  await page.locator('#kemendag-food').scrollIntoViewIfNeeded();
  await expect(page.locator('.chart-box canvas')).toHaveCount(1);
});

test('a change of the survey keeps the food, or takes one of the same kind', async ({ page }) => {
  await page.goto('/pangan/?pangan=minyak-curah');
  // A click before the scripts start does nothing.
  await expect(page.locator('.map-legend')).toBeVisible();
  await page.getByRole('button', { name: 'Kemendag', exact: true }).click();
  await expect(page.locator('.map-card')).toContainText('Minyak goreng curah');
  await foodRow(page, 'Minyakita').getByRole('button').click();
  await page.getByRole('button', { name: 'Bank Indonesia', exact: true }).click();
  await expect(page.locator('.map-card')).toContainText('Minyak goreng curah');
});

test('borders that do not load can be tried again', async ({ page }) => {
  const borders = /\/_astro\/regencies[^/]*\.json$/;

  await page.route(borders, (route) => route.abort());
  await page.goto('/pangan/?survei=kemendag');
  await expect(page.getByRole('alert')).toContainText('Data tidak dapat dimuat.');
  await page.unroute(borders);

  const answer = page.waitForResponse(borders);

  await page.getByRole('button', { name: 'Coba lagi' }).click();
  expect((await answer).ok()).toBe(true);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.map-message')).toHaveCount(0);
});

test('the prices of the ministry have their own dates', async ({ page, request }) => {
  const [bank, ministry] = await Promise.all(
    ['/api/latest.json', '/api/kemendag/latest.json'].map(async (path) => (await request.get(path)).json()),
  );
  const show = (date) =>
    new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));
  const { date, same_since: since } = ministry.foods['beras-medium'].cities['93.04'];

  await page.goto('/kota/kab-asmat/');
  await expect(page.locator('.site-freshness')).toContainText(
    `Pangan: BI ${show(bank.date)}, Kemendag ${show(ministry.date)}.`,
  );
  await expect(page.locator('.tbl').last().locator('tbody tr').first().locator('td').last()).toHaveText(show(date));
  await expect(page.locator('.tbl').last().locator('tbody tr').first().locator('td').nth(-2)).toHaveText(show(since));
});
