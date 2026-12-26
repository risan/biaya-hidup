import assert from 'node:assert/strict';
import test from 'node:test';
import { addPrices, readPrice, readPrices } from './pertamina.js';

const fuels = [
  { id: 'pertalite', name: 'Pertalite', source_name: 'PERTALITE' },
  { id: 'dexlite', name: 'Dexlite', source_name: 'DEXLITE' },
];
const regions = [
  { code: '11', source_name: 'Prov. Aceh' },
  { code: '11.72', source_name: 'Free Trade Zone (FTZ) Sabang' },
];

// The prices of Pertalite and Dexlite in each region.
const answerOf = (rows) => ({
  data: {
    data: rows.map(([province, pertalite, dexlite, updatedDate = '2026-09-02T00:01:00.000Z']) => ({
      province,
      list_price: [
        ['DEXLITE', dexlite],
        ['PERTALITE', pertalite],
        ['PERTAMAX PERTASHOP', '16200'],
        ['PERTAMINA BIOSOLAR NON SUBSIDI', '0'],
      ].map(([product, price]) => ({ product, price, updatedDate })),
    })),
  },
});
const good = [
  ['Free Trade Zone (FTZ) Sabang', 'Rp 10.000', '0'],
  ['Prov. Aceh', '10000', '24200'],
];

test('a price has many forms, and 0 means that the fuel is not sold', () => {
  assert.deepEqual(['24200', 'Rp 10.000', 'Rp10,000', '0'].map(readPrice), [24_200, 10_000, 10_000, null]);

  for (const bad of ['', '-', '24.2', '2420', '242000', '24200 / 25000', 'Rp 10.0000']) {
    assert.throws(() => readPrice(bad), /is not a price/, bad);
  }
});

test('each fuel has the price of each region', () => {
  assert.deepEqual(readPrices(answerOf(good), { fuels, regions }), [
    { id: 'pertalite', from: '2026-09-02', prices: { 11: 10_000, 11.72: 10_000 } },
    { id: 'dexlite', from: '2026-09-02', prices: { 11: 24_200, 11.72: null } },
  ]);
});

test('other regions or fuels than expected stop the collector', () => {
  const read = (rows, change = () => {}) => {
    const answer = answerOf(rows);

    change(answer.data.data[0].list_price);

    return () => readPrices(answer, { fuels, regions });
  };

  assert.throws(read(good.slice(1)), /Other regions/);
  assert.throws(read([good[0], good[0]]), /Other regions/);
  assert.throws(read([...good, ['Prov. Baru', '10000', '24200']]), /Other regions/);
  assert.throws(
    read(good, (list) => list.pop()),
    /other fuels/,
  );
  assert.throws(
    read(good, (list) => list.push({ product: 'NEW', price: '1' })),
    /other fuels/,
  );
  assert.throws(
    read(good, (list) => list.splice(0, 1, list[1])),
    /other fuels/,
  );
  assert.throws(read(good.map(([name, pertalite]) => [name, pertalite, '0'])), /Dexlite has no price/);
});

test('a new row starts only when a price changed', () => {
  const saved = [{ from: '2026-08-01', until: '', 11: '24200', 11.72: '' }];
  const add = (prices, from = '2026-09-02', rows = saved) =>
    addPrices(rows, { id: 'dexlite', from, prices: { 11: 24_200, 11.72: null, ...prices } }, '2026-09-05');

  assert.equal(add({}), saved);
  assert.deepEqual(add({ 11: 25_000 }), [
    { ...saved[0], until: '2026-09-01' },
    { from: '2026-09-02', until: '', 11: 25_000, 11.72: null },
  ]);
  // A fuel that is sold in a new place, with an old date on the list.
  assert.deepEqual(add({ 11.72: 23_000 }, '2026-08-01'), [
    { ...saved[0], until: '2026-09-04' },
    { from: '2026-09-05', until: '', 11: 24_200, 11.72: 23_000 },
  ]);
  // A second correction on the same day.
  assert.deepEqual(add({ 11: 25_000 }, '2026-08-01', [{ ...saved[0], from: '2026-09-05' }]), [
    { from: '2026-09-05', until: '', 11: 25_000, 11.72: null },
  ]);
  assert.throws(() => add({ 11: 50_000 }), /jumped/);
  assert.throws(() => add({ 11: 25_000 }, '2026-10-01'), /price list of 2026-10-01/);
});
