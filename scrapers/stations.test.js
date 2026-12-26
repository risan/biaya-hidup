import assert from 'node:assert/strict';
import test from 'node:test';
import { BRANDS } from '../src/lib/station-names.js';
import { addList, readArticle, readPrices, readShell, readTime, update } from './stations.js';

const ADDRESS = 'https://news.example/harga-bbm';
const PRICES = { ron92: 16_130, ron95: 19_330, diesel: 25_420 };
const dots = (price) => price.toLocaleString('id-ID');
const bpList = ({ ron92, ron95, diesel }) =>
  `<li>BP 92: Rp ${dots(ron92)} per liter</li><li>BP Ultimate: Rp${dots(ron95)} per liter</li>BP Ultimate Diesel: ${dots(diesel)}<br/>`;
const VIVO =
  '<p>VIVO Revvo 92: Rp 16.130 per liter</p><p>Revvo 95 (RON 95): Rp 19.330/liter</p><p>VIVO Diesel Primus: -</p>';
const article = (time, body) =>
  `<script>{"datePublished": "${time}:01+07:00"}</script><p>BP 92 dibanderol Rp 9.999 per liter.</p>${body}`;
const shellPage = (rows) =>
  JSON.stringify({ a: [{ text: `<table><tr><th>Jenis BBM</th>\n<th>Harga per Liter</th></tr>${rows}</table>` }] });
const SHELL = `<tr><td>Shell V-Power</td>
<td>Rp19.330</td></tr><tr><td>Shell V-Power Nitro+</td><td>Rp19.600</td></tr>`;
const row = (brand, seen, prices) => ({ brand, from: '2026-12-01', seen, ron98: '', ...prices });
const ROWS = [
  row('vivo', '2026-12-20T11:43', PRICES),
  row('bp', '2026-12-26T07:45', PRICES),
  row('shell', '2026-12-26T15:20', { ron92: '', ron95: '19330', ron98: '19600', diesel: '' }),
];

test('an article has the lists of BP and Vivo, with its own time', () => {
  const html = article('2027-01-01T11:43', `${bpList({ ron92: 16_135, ron95: 19_335, diesel: 25_425 })}${VIVO}`);

  assert.equal(readTime(html, ADDRESS), '2027-01-01T11:43');
  assert.deepEqual(readArticle(html, 'bp'), { ron92: 16_135, ron95: 19_335, diesel: 25_425 });
  assert.deepEqual(readArticle(html, 'vivo'), { ron92: 16_130, ron95: 19_330, diesel: null });
  assert.throws(() => readTime('<p></p>', ADDRESS), /No date/);
});

test('a list that misses a fuel is not used, and two prices stop', () => {
  assert.equal(readArticle('<li>BP 92: Rp 16.130</li><li>BP Ultimate: Rp 19.330</li>', 'bp'), null);
  assert.throws(() => readPrices('<p>BP 92: Rp 16.200</p><p>BP 92: Rp 16.130</p>', BRANDS.bp.products), /two prices/);
});

test('the names of Shell are not mixed, and a row that cannot be read stops', () => {
  assert.deepEqual(readShell(JSON.parse(shellPage(SHELL))), { ron95: 19_330, ron98: 19_600 });

  for (const cells of [
    'Shell V-Power Diesel</td><td>Rp25,420',
    'Shell V-Power Diesel*</td><td>Rp25.420',
    'Baru</td><td>-',
  ]) {
    assert.throws(() => readShell(JSON.parse(shellPage(`${SHELL}<tr><td>${cells}</td></tr>`))), /has changed/);
  }

  assert.throws(() => readShell(JSON.parse(shellPage(''))), /has changed/);
  assert.throws(() => readShell({}), /has changed/);
});

test('a new price adds a row, the same prices move the last time, and an older list changes nothing', () => {
  const list = { brand: 'bp', time: '2027-01-01T08:00', prices: PRICES, url: ADDRESS };
  const same = addList(ROWS, list);

  assert.deepEqual(same, [ROWS[0], { ...ROWS[1], seen: list.time, url: ADDRESS }, ROWS[2]]);
  assert.equal(addList(ROWS, { ...list, time: '2026-12-26T07:45', prices: { ron92: 1 } }), ROWS);

  // The new prices came later on the same day, and then a correction.
  const next = addList(same, { ...list, time: '2027-01-01T17:00', prices: { ...PRICES, ron92: 15_000 } });
  const corrected = addList(next, { ...list, time: '2027-01-01T18:00', prices: { ...PRICES, ron92: 15_100 } });

  assert.equal(next.length, 4);
  assert.deepEqual([next[3].from, next[3].ron92, next[3].ron98], ['2027-01-01', 15_000, null]);
  assert.equal(corrected.length, 4);
  assert.equal(corrected[3].ron92, 15_100);
});

test('a price that jumped is not saved, also after a time without the fuel', () => {
  const list = { brand: 'bp', time: '2027-01-01T08:00', prices: PRICES, url: ADDRESS };
  const gone = addList(ROWS, { ...list, prices: { ...PRICES, diesel: null } });
  const jump = { ...list, time: '2027-01-02T08:00', prices: { ...PRICES, diesel: 50_000 } };

  assert.throws(() => addList(ROWS, jump), /bp diesel went from 25420 to 50000/);
  assert.throws(() => addList(gone, jump), /bp diesel went from 25420 to 50000/);
  assert.throws(() => addList(ROWS, { ...list, prices: { ...PRICES, ron92: 7_000 } }), /bp ron92 went from/);
  // Shell never had this fuel, so the other companies have the usual price.
  assert.throws(
    () => addList(ROWS, { ...list, brand: 'shell', prices: { ron92: 59_000, ron95: 19_330, ron98: 19_600 } }),
    /shell ron92 went from 16130/,
  );
});

const CNBC = 'https://www.cnbcindonesia.com/news/20270101-4-1/harga-bbm-di-spbu';
const DETIK = 'https://finance.detik.com/energi/d-1/harga-bbm-di-spbu';

// The pages by a part of their address. A page that is missing fails.
async function runWith(pages, now = '2027-01-02T15:20') {
  const { rows, errors } = await update(ROWS, {
    now,
    get: async (url) => {
      const key = Object.keys(pages).find((part) => url.includes(part));

      if (!key) {
        throw new Error(`${url} answered 404`);
      }

      return pages[key];
    },
  });

  return {
    last: (brand) => rows.findLast((item) => item.brand === brand),
    errors: errors.map(({ message }) => message),
  };
}

test('a source, an article or a list that fails does not stop the others', async () => {
  const twoPrices = `${bpList(PRICES)}<p>BP 92: Rp 16.200</p>${VIVO}`;
  const { last, errors } = await runWith({
    'cnbcindonesia.com/tag': `${CNBC}-a ${CNBC}-b`,
    'spbu-b': article('2027-01-01T07:00', bpList(PRICES)),
    'detik.com/tag': DETIK,
    'energi/d-1': article('2027-01-01T11:43', twoPrices),
  });

  assert.equal(last('bp').seen, '2027-01-01T07:00');
  assert.equal(last('vivo').seen, '2027-01-01T11:43');
  assert.equal(last('shell').seen, '2026-12-26T15:20');
  assert.equal(errors.length, 3);
  assert.match(errors.join(), /shell.*404.*spbu-a answered 404.*BP 92 has two prices/);
});

test('the later of two lists of a day is saved, and somebody hears that they are different', async () => {
  const pages = {
    'shell.co.id': shellPage(SHELL),
    'cnbcindonesia.com/tag': CNBC,
    'news/2027': article('2027-01-01T07:00', bpList(PRICES)),
    'detik.com/tag': DETIK,
    'energi/d-1': article('2027-01-01T11:43', bpList({ ...PRICES, ron92: 15_005 })),
  };
  const { last, errors } = await runWith(pages);

  assert.deepEqual([last('bp').ron92, last('bp').from], [15_005, '2027-01-01']);
  assert.deepEqual(errors, [`Two lists of bp on one day are different: ${CNBC} and ${DETIK}`]);
  assert.equal(last('shell').seen, '2027-01-02T15:20');
});

test('it fails when nobody saw the prices of a company for 45 days', async () => {
  const pages = { 'shell.co.id': shellPage(SHELL), 'cnbcindonesia.com/tag': '', 'detik.com/tag': '' };

  assert.deepEqual((await runWith(pages, '2027-02-03T15:20')).errors, []);
  assert.match((await runWith(pages, '2027-02-04T15:20')).errors.join(), /^No new list of vivo since 2026-12-20/);
});
