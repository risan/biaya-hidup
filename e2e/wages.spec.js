import { readFileSync } from 'node:fs';
import { parseCsv } from '../src/lib/csv.js';
import { expect, test } from './fixtures.js';

const decisions = JSON.parse(readFileSync('data/wages/decisions.json', 'utf8'));
const ministry = parseCsv(readFileSync('data/wages/provinces.csv', 'utf8'));
const thisYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();

// The newest wage of a province until a year, from our files and not from the page, so that an old build fails.
function umpOf(province, last = thisYear) {
  const official = ministry.findLast((row) => Number(row.year) <= last);
  const decision = decisions.findLast((item) => item.province === province && item.year <= last);

  return decision?.year > Number(official.year)
    ? { year: decision.year, wage: Math.round(decision.ump), url: decision.umpUrl }
    : {
        year: Number(official.year),
        wage: Math.round(official[province]),
        url: 'https://satudata.kemnaker.go.id/data',
      };
}

test('a reader opens a province in the list, and the address keeps it', async ({ page, request }) => {
  const { provinces } = await (await request.get('/api/upah/provinsi.json')).json();
  const row = page.locator('.wage-list > li').filter({ hasText: 'Jawa Timur' });

  await page.goto('/upah/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.locator('.wage-list > li')).toHaveCount(38);
  await expect(page.locator('.wage-list > li').first()).toContainText('DKI Jakarta');
  await expect(row).toContainText(`Rp${Math.round(provinces['35'].wage).toLocaleString('id-ID')}`);
  await row.getByRole('button').click();
  await expect(page).toHaveURL('/upah/?provinsi=35');
  await expect(row.locator('.buys')).toContainText(/Beras medium\s*\d+ kg/);
  await page.reload();
  // The province is far down in the list.
  await expect(row.locator('.years > li').first()).toBeInViewport();
  await expect(row.locator('.years > li')).toHaveCount(Object.keys(provinces['35'].history).length);
  await row.getByRole('button').click();
  await expect(page).toHaveURL('/upah/');
});

test('the wages can be compared with the cost of a decent life', async ({ page, request }) => {
  const rows = page.locator('.wage-list > li');

  await page.goto('/upah/?provinsi=34');
  await expect(page.locator('.wage-list .is-selected')).toContainText(/\(KHL\) \d{4}: Rp\d\.\d{3}\.\d{3} per bulan/);
  await page.getByRole('button', { name: 'UMP dan biaya hidup layak' }).click();
  await expect(page).toHaveURL(/peta=khl/);
  await expect(page.locator('.map-legend')).toContainText('100%');
  await expect(page.locator('.map-panel')).toContainText(/mencapai KHL \d{4} di \d+ dari 38 provinsi/);

  const shares = (await rows.locator('.change').allTextContents()).map((text) => Number.parseInt(text, 10));

  expect(shares).toEqual(shares.toSorted((a, b) => b - a));
  await page.reload();
  await expect(rows.first()).toContainText(`${shares[0]}%`);
  await page.goto('/en/kota/kab-sleman/');
  await expect(page.locator('main')).toContainText(/\(KHL\) in DI Yogyakarta in \d{4} is Rp\d,\d{3},\d{3} per month/);
  expect((await (await request.get('/csv/upah/khl.csv')).text()).split('\n')[0]).toContain('year,11,12');
});

test('a province has its average wage next to the minimum wage', async ({ page, request }) => {
  const average = parseCsv(await (await request.get('/csv/pendapatan/upah.csv')).text()).at(-1);
  const { provinces } = await (await request.get('/api/upah/provinsi.json')).json();
  const year = average.date.slice(0, 4);
  const share = Math.round((average['34'] / provinces['34'].history[year]) * 100);

  await page.goto('/upah/?provinsi=34');
  await expect(page.locator('.wage-list .is-selected')).toContainText(
    `Rp${Number(average['34']).toLocaleString('id-ID')} per bulan, ${share}% dari UMP ${year}.`,
  );
});

test('a click on the map opens the province', async ({ page }) => {
  await page.goto('/upah/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  const box = await page.locator('.map-canvas').boundingBox();

  // The borders arrive after the map. Kalimantan is in the middle of it.
  await expect(async () => {
    await page.mouse.click(box.x + box.width * 0.38, box.y + box.height * 0.43);
    await expect(page.locator('.wage-list .is-selected')).toContainText('Kalimantan', { timeout: 500 });
  }).toPass();
  await expect(page).toHaveURL(/provinsi=6\d/);
});

test.describe('the lists of minimum wages, on a small phone without JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 360, height: 740 } });

  const rowOf = (page, name) =>
    page.locator('.umk tbody tr').filter({ has: page.getByRole('link', { name, exact: true }) });
  const isTooWide = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  const cellIn = async (page, name, year) => {
    const years = await page.locator('.umk thead th').allTextContents();

    return rowOf(page, name).locator('th, td').nth(years.indexOf(year));
  };

  for (const { lang, title, medan } of [
    { lang: '', title: /^UMK \d{4} Sumatera Utara · /, medan: 'Rp4.595.310' },
    { lang: '/en', title: /^Minimum wages \(UMK\) \d{4} in Sumatera Utara · /, medan: 'Rp4,595,310' },
  ]) {
    test(`a reader goes from all provinces to a city${lang}`, async ({ page }) => {
      await page.goto(`${lang}/upah/umk/`);
      await expect(page.locator('.umk tbody tr')).toHaveCount(38);
      expect(await isTooWide(page)).toBe(false);

      // Every number has a link to its source.
      const numbers = page.locator('.umk td').filter({ hasText: /Rp\d/ });

      expect(await numbers.count()).toBeGreaterThan(38);
      await expect(numbers.locator('a[href^="http"]')).toHaveCount(await numbers.count());
      await page.getByRole('link', { name: 'Sumatera Utara', exact: true }).click();
      await expect(page).toHaveTitle(title);
      expect(await isTooWide(page)).toBe(false);
      await expect(page.locator('.notes a[href^="http"]').first()).toBeVisible();
      // The column of 2027 goes away when there are two newer years.
      await expect(await cellIn(page, 'Kota Medan', '2027')).toHaveText(medan);
      await expect(await cellIn(page, 'Kab. Nias', '2027')).toHaveText(/^Rp3[.,]410[.,]000\*$/);
      await page.getByRole('link', { name: 'Kota Medan', exact: true }).click();
      await expect(page).toHaveURL(`${lang}/kota/medan/`);
      await expect(page).toHaveTitle(/UMK.* \d{4} .*Kota Medan · /);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        'content',
        /Kota Medan, Sumatera Utara: Rp\d/,
      );
    });

    test(`the longest name of a province fits${lang}`, async ({ page }) => {
      await page.goto(`${lang}/kota/kab-bangka/`);
      expect(await isTooWide(page)).toBe(false);
      await page.locator('a[href*="/upah/umk/"]').click();
      await expect(page).toHaveURL(`${lang}/upah/umk/kepulauan-bangka-belitung/`);
      expect(await isTooWide(page)).toBe(false);
    });
  }
});

test('the page of a city has its own wage with the decision, and the one of its province', async ({ page }) => {
  await page.goto('/kota/surabaya/');
  await expect(page.locator('main')).toContainText(
    /\(UMK\) Kota Surabaya tahun \d{4} adalah Rp\d\.\d{3}\.\d{3} per bulan/,
  );
  await expect(page.locator('main')).toContainText('(UMP) Jawa Timur tahun');
  await expect(page.getByRole('link', { name: /Keputusan Gubernur Jawa Timur Nomor/ }).first()).toHaveAttribute(
    'href',
    /^https:.*\.pdf$/,
  );
  // In Lampung each place has its own decision.
  await page.goto('/kota/bandar-lampung/');
  await expect(page.getByRole('link', { name: /Keputusan Gubernur Lampung Nomor G\// }).first()).toBeVisible();
  await page.goto('/kota/pekanbaru/');
  await expect(page.getByRole('link', { name: 'Berita resmi Pemerintah Provinsi Riau' })).toBeVisible();
  await page.goto('/kota/medan/');
  await expect(page.getByRole('link', { name: 'Berita Antara', exact: true })).toBeVisible();
  await page.goto('/en/sources/');
  await expect(page.getByRole('link', { name: 'Official news of the government of Riau', exact: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('844/11/2026');

  const decisionsOf = (province) =>
    page
      .getByRole('listitem')
      .filter({ hasText: /^UMK 2027/ })
      .filter({ hasText: province });

  await expect(
    decisionsOf('Sumatera Utara').getByRole('link', { name: 'News of Antara', exact: true }),
  ).toHaveAttribute('href', /antaranews\.com\/berita\/5923388\//);
  // Three decisions of the governor, and news that names the other places.
  await expect(decisionsOf('Sulawesi Selatan')).toContainText(
    '1993/XI/Tahun 2026 of the governor of Sulawesi Selatan; News of',
  );
  await expect(
    decisionsOf('Sulawesi Selatan').getByRole('link', { name: 'News of detikcom', exact: true }),
  ).toHaveAttribute('href', /detik\.com\/sulsel\//);
  await expect(page.locator('main')).not.toContainText('Decision UMK');
  await page.goto('/kota/jakarta-selatan/');
  await expect(page.locator('main')).toContainText('Upah ini berlaku di seluruh Jakarta.');
});

test('the page of a city has the wage of this year with its source, and the years that we do not know', async ({
  page,
}) => {
  for (const [slug, code, name] of [
    ['banda-aceh', '11.71', 'Aceh'],
    ['padang', '13.71', 'Sumatera Barat'],
    ['kab-pringsewu', '18.10', 'Lampung'],
  ]) {
    const province = code.slice(0, 2);
    const { year, wage, url } = umpOf(province);
    const entryOf = (wanted) => decisions.find((item) => item.province === province && item.year === wanted);
    const isMissing = (wanted) => !entryOf(wanted) || entryOf(wanted).unknown?.includes(code);
    const years = [year, ...(entryOf(year + 1) ? [year + 1] : [])].filter(isMissing);
    const main = page.locator('main');

    await page.goto(`/kota/${slug}/`);
    await expect(main).toContainText(`(UMP) ${name} tahun ${year} adalah Rp${wage.toLocaleString('id-ID')} per bulan`);
    await expect(page.getByRole('link', { name: `UMP ${year}`, exact: true })).toHaveAttribute('href', url);
    await expect(main.getByText('Kami belum menemukan sumber yang jelas')).toHaveCount(years.length ? 1 : 0);

    if (years.length) {
      await expect(main).toContainText(new RegExp(`\\(UMK\\) untuk .* pada tahun ${years.join(' dan ')}\\.`));
    }
  }
});

test('the wages work in English without WebGL, and the other language keeps the province', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/en/upah/?provinsi=35');
  await expect(page.locator('.map-message')).toBeVisible();
  await expect(page.locator('.wage-list .is-selected')).toContainText('What the wage of 1 month buys');
  await page.locator('.lang-switch').getByRole('link', { name: 'ID' }).click();
  await expect(page).toHaveURL('/upah/?provinsi=35');
  await expect(page.locator('.wage-list .is-selected')).toContainText('Yang bisa dibeli dengan upah 1 bulan');
});

test('borders that do not load can be tried again', async ({ page }) => {
  await page.route('**/provinces.*.json', (route) => route.abort());
  await page.goto('/upah/');
  await expect(page.getByRole('alert')).toContainText('Data tidak dapat dimuat.');
  await page.unroute('**/provinces.*.json');
  await page.getByRole('button', { name: 'Coba lagi' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a province in the list has the wages of its cities, with links to their pages', async ({ page }) => {
  await page.goto('/en/upah/?provinsi=35');
  await expect(page.locator('.city-wages tbody tr')).toHaveCount(38);
  await expect(page.locator('.city-wages tbody tr').first()).toContainText(/Surabaya\s*Rp\d,\d{3},\d{3}/);
  // All its places have a wage of their own, and it still shows the one of the province.
  for (const last of [thisYear, thisYear + 1]) {
    const { year, wage } = umpOf('35', last);

    await expect(page.locator('.wage-details')).toContainText(`UMP ${year}: Rp${wage.toLocaleString('en-US')}`);
  }

  await page.locator('.city-wages').getByRole('link', { name: 'Surabaya' }).click();
  await expect(page).toHaveURL('/en/kota/surabaya/');
  await expect(page.locator('main')).toContainText('The minimum wage (UMK) of Kota Surabaya');
});

test('a place without a wage of its own shows the one of the province in the same year', async ({ page }) => {
  // Kebumen, in 2027.
  const decision = decisions.findLast(({ province }) => province === '33');

  test.skip(!decision.without.includes('33.05'), 'Kebumen has its own wage again');

  const ump = `Rp${Math.round(decision.ump).toLocaleString('id-ID')}`;

  await page.goto('/kota/kab-kebumen/');
  await expect(page.locator('main')).toContainText(
    new RegExp(
      `${decision.year}, Kabupaten Kebumen tidak punya .*UMP\\)? yang berlaku.*${ump.replaceAll('.', '\\.')} per bulan`,
    ),
  );
  await page.goto('/upah/?provinsi=33');
  await expect(page.locator('.city-wages tbody tr').filter({ hasText: 'Kab. Kebumen' })).toContainText('UMP');
  await expect(page.locator('.wage-details')).toContainText(`UMP ${decision.year}: ${ump}`);
  // Papua Pegunungan has no UMK at all.
  await page.goto('/upah/?provinsi=95');
  await expect(page.locator('.wage-details')).toContainText('Tidak ada kota atau kabupaten di provinsi ini');
  await expect(page.locator('.city-wages')).toHaveCount(0);
});

test('our living wage has each step of a city, and its own number on the page of the city', async ({
  page,
  request,
}) => {
  const rows = parseCsv(await (await request.get('/csv/upah/layak.csv')).text());
  const { family_need: need, tempe } = rows.find(({ code }) => code === '32.73');
  const rupiah = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;

  expect(rows.length).toBeGreaterThan(500);
  await page.goto('/upah/layak/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(page.locator('.answer')).toContainText('di Indonesia');
  await page.locator('#place').fill('bandung');
  await page.getByRole('option', { name: 'Bandung', exact: true }).click();
  await expect(page).toHaveURL('/upah/layak/?kota=32.73');
  await expect(page.locator('.answer')).toContainText(rupiah(need));
  await expect(page.locator('.steps tr').filter({ hasText: 'Tempe' })).toContainText(rupiah(tempe));
  await expect(page.locator('.steps > li').last()).toContainText(`÷ 0,45 ≈ ${rupiah(need)}`);
  await expect(page.locator('.compared')).toContainText(/Upah minimum kota\/kabupaten \(UMK\) \d{4}/);
  await page.getByRole('link', { name: 'Biaya hidup di Bandung' }).click();
  await expect(page.locator('main')).toContainText(`di Kota Bandung perlu sekitar ${rupiah(need)} per bulan`);
  await page.getByRole('link', { name: 'Lihat cara menghitungnya' }).click();
  await expect(page).toHaveURL('/upah/layak/?kota=32.73');
});

test('our living wage says what we do not know about a place', async ({ page, request }) => {
  const rows = parseCsv(await (await request.get('/csv/upah/layak.csv')).text());
  const known = new Set(parseCsv(await (await request.get('/csv/upah/kota.csv')).text()).map(({ code }) => code));
  const incomplete = rows.find(({ own_prices: own }) => own !== '11');
  const unknown = rows.find(({ code }) => !known.has(code) && !code.startsWith('31.'));

  await page.goto(`/upah/layak/?kota=${incomplete.code}`);
  await expect(page.locator('.steps td').filter({ hasText: '*' })).toHaveCount(11 - Number(incomplete.own_prices));
  await expect(page.locator('.steps')).toContainText('* Kota ini tidak punya harga yang wajar');
  await page.goto(`/upah/layak/?kota=${unknown.code}`);
  await expect(page.locator('.compared')).toContainText('Kami belum tahu apakah tempat ini punya upah minimum sendiri');
  await page.goto('/upah/layak/?kota=31.71');
  await expect(page.locator('.answer')).toContainText('Jakarta Pusat');
  await expect(page.locator('.compared')).not.toContainText('Kami belum tahu');
});

test('a reader compares the rent of cities, and finds it on the page of a city', async ({ page, request }) => {
  const [contract, monthly] = parseCsv(await (await request.get('/csv/sewa.csv')).text()).slice(-2);
  const rupiah = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;
  const answer = page.locator('.map-panel [role="status"]');
  // Without it, a reader thinks that the same house has another price.
  const warning = page.locator('main').getByText('BPS tidak menulis ukuran rumahnya');

  await page.goto('/');
  await expect(warning).toBeVisible();
  await page.goto('/sewa/');
  await expect(warning).toBeVisible();
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  await expect(answer).toContainText('Angka tengah 150 kota');
  await page.locator('#place').fill('bandung');
  await page.getByRole('option', { name: 'Bandung', exact: true }).click();
  await expect(answer).toContainText(rupiah(contract['32.73']));
  await expect(answer).toContainText('Upah minimum kota/kabupaten (UMK)');
  await page.getByRole('button', { name: 'Sewa', exact: true }).click();
  await expect(page).toHaveURL('/sewa/?kota=32.73&jenis=sewa');
  await expect(answer.locator('.is-ours')).toContainText(rupiah(monthly['32.73']));
  await page.getByRole('link', { name: 'Biaya hidup di Bandung' }).click();
  await expect(page.locator('main')).toContainText(`kontrak rumah ${rupiah(contract['32.73'])}`);
  await expect(warning).toBeVisible();
  await page.goto('/kota/jakarta-selatan/');
  await expect(page.locator('main')).toContainText(`kontrak rumah ${rupiah(contract['31'])}`);
});

test('a reader finds school fees, fares and water of a city on the maps and on its page', async ({ page, request }) => {
  const read = async (file) => parseCsv(await (await request.get(`/csv/${file}.csv`)).text());
  const [fees, fares, water] = await Promise.all(['sekolah', 'angkutan', 'air'].map(read));
  const rupiah = (value) => `Rp${Number(value).toLocaleString('id-ID')}`;
  const answer = page.locator('.map-panel [role="status"]');
  const university = fees.findLast(({ kind }) => kind === 'kuliah');
  const { price, company } = water.find(({ code }) => code === '32.73');

  await page.goto('/sekolah/');
  await page.locator('#place').fill('bandung');
  await page.getByRole('option', { name: 'Bandung', exact: true }).click();
  await page.getByRole('button', { name: 'Kuliah' }).click();
  await expect(page).toHaveURL('/sekolah/?kota=32.73&jenis=kuliah');
  await expect(answer.locator('.is-ours')).toContainText(rupiah(university['32.73']));
  // The schools are too different for a list from expensive to cheap.
  await expect(page.locator('.price-list')).toHaveCount(0);

  await page.goto('/angkutan/?kota=32.73');
  await expect(answer).toContainText(rupiah(fares.at(-1)['32.73']));
  await page.goto('/air/?kota=32.73');
  await expect(answer).toContainText(rupiah(price));
  await expect(answer).toContainText(company);

  await page.getByRole('link', { name: 'Biaya hidup di Bandung' }).click();

  for (const text of [university['32.73'], fares.at(-1)['32.73'], price].map(rupiah)) {
    await expect(page.locator('main')).toContainText(text);
  }
});

test('a fee far from other cities has a warning, and a missing one says so', async ({ page, request }) => {
  const rows = parseCsv(await (await request.get('/csv/sekolah.csv')).text()).slice(-5);
  const codes = Object.keys(rows[0]).filter((code) => /^\d\d\.\d\d$/.test(code));
  const highest = codes.toSorted((a, b) => rows[1][b] - rows[1][a])[0];
  const missing = codes.find((code) => rows.some((row) => !row[code]));
  const answer = page.locator('.map-panel [role="status"]');

  await page.goto(`/sekolah/?kota=${highest}`);
  await expect(answer).toContainText('Mungkin sekolahnya sangat berbeda');
  await page.goto(`/kota/bandingkan/?kota=${highest}`);
  await expect(page.getByRole('row').filter({ hasText: 'SD swasta' }).getByRole('cell').nth(1)).toContainText(
    'Jauh dari kota lain',
  );
  test.skip(!missing, 'BPS has all fees');
  await page.goto(`/sekolah/?kota=${missing}`);
  await expect(answer).toContainText('Tidak ada harga');
  await page.getByRole('link', { name: 'Biaya hidup di' }).click();
  await expect(page.locator('main')).toContainText('Tidak ada harga');
});

test('the page of a place without a fare or a water price says so', async ({ page, request }) => {
  const [fares] = parseCsv(await (await request.get('/csv/angkutan.csv')).text()).slice(-1);

  // The water company of Batam does not belong to the city.
  await page.goto('/kota/batam/');
  await expect(page.locator('main')).toContainText('tidak punya perusahaan air sendiri');
  test.skip(Boolean(fares['51.71']), 'BPS has a fare in Denpasar');
  await page.goto('/kota/denpasar/');
  await expect(page.locator('main')).toContainText('BPS tidak punya tarif angkutan kota di sini');
});
