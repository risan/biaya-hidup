import assert from 'node:assert/strict';
import test from 'node:test';
import { BRANDS } from '../src/lib/station-names.js';
import { addList, readArticle, readPrices, readShell } from './stations.js';

const page = (body, time = '2027-01-01T11:43:01+07:00') =>
  `<script>{"datePublished": "${time}"}</script><p>BP 92 dibanderol Rp 9.999 per liter.</p>${body}`;
const ADDRESS = 'https://news.example/harga-bbm';
const BP = '<li>BP 92: Rp 16.130 per liter</li><li>BP Ultimate: Rp19.330 per liter</li>BP Ultimate Diesel: 25.420<br/>';
const VIVO =
  '<p>VIVO Revvo 92: Rp 16.130 per liter</p><p>Revvo 95 (RON 95): Rp 19.330/liter</p><p>VIVO Diesel Primus: -</p>';

test('an article has the lists of BP and Vivo, with its own time', () => {
  assert.deepEqual(readArticle(page(BP + VIVO), ADDRESS), [
    {
      brand: 'bp',
      time: '2027-01-01T11:43',
      prices: { ron92: 16_130, ron95: 19_330, diesel: 25_420 },
      url: ADDRESS,
    },
    { brand: 'vivo', time: '2027-01-01T11:43', prices: { ron92: 16_130, ron95: 19_330, diesel: null }, url: ADDRESS },
  ]);
});

test('a list that misses a fuel is not used, and two prices or no date stop', () => {
  assert.deepEqual(readArticle(page('<li>BP 92: Rp 16.130</li><li>BP Ultimate: Rp 19.330</li>'), ADDRESS), []);
  assert.throws(() => readArticle(page(`${BP}<p>BP 92: Rp 16.200</p>`), ADDRESS), /BP 92 has two prices/);
  assert.throws(() => readArticle(BP, ADDRESS), /No date/);
});

test('the names of Shell are not mixed, and a fuel that is gone has no price', () => {
  const table = `<table><tr><th>Jenis BBM</th><th>Harga per Liter</th></tr><tr><td>Shell V-Power</td>
<td>Rp19.330</td></tr><tr><td>Shell V-Power Nitro+</td><td>Rp19.600</td></tr></table>`;

  assert.deepEqual(readShell({ a: [{ model: { text: table } }] }), { ron95: 19_330, ron98: 19_600 });
  assert.deepEqual(readPrices('<p>Shell Super: -</p>', BRANDS.shell.products), { ron92: null });
  assert.throws(() => readShell({ a: ['Harga per Liter'] }), /No prices/);
});

test('a new price adds a row, the same prices move the last day, and an older list changes nothing', () => {
  const rows = [
    { brand: 'bp', from: '2026-12-01', seen: '2026-12-26', ron92: '16130', ron95: '19330', ron98: '', diesel: '25420' },
    { brand: 'shell', from: '2026-12-12', seen: '2026-12-27', ron92: '', ron95: '19330', ron98: '19600', diesel: '1' },
  ];
  const list = {
    brand: 'bp',
    time: '2027-01-01T11:43',
    prices: { ron92: 16_130, ron95: 19_330, diesel: 25_420 },
    url: ADDRESS,
  };

  assert.deepEqual(addList(rows, list), [{ ...rows[0], seen: '2027-01-01', url: ADDRESS }, rows[1]]);
  assert.equal(addList(rows, { ...list, time: '2026-12-26T08:00', prices: { ron92: 1 } }), rows);

  const next = addList(rows, { ...list, prices: { ...list.prices, ron92: 15_000 } });

  assert.equal(next.length, 3);
  assert.deepEqual(
    [next[2].from, next[2].seen, next[2].ron92, next[2].ron98],
    ['2027-01-01', '2027-01-01', 15_000, null],
  );
  assert.throws(() => addList(rows, { ...list, prices: { ...list.prices, diesel: 50_000 } }), /bp diesel went from/);
  assert.throws(() => addList(rows, { ...list, prices: { ...list.prices, ron92: 7_000 } }), /bp ron92 went from/);
});
