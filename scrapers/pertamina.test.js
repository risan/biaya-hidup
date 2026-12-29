import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { addPrices, readList, readPrice, update } from './pertamina.js';

const fuels = [
  { id: 'pertalite', source_name: 'PERTALITE' },
  { id: 'dexlite', source_name: 'DEXLITE' },
];
const regions = [
  { code: '11', source_name: 'Prov. Aceh' },
  { code: '11.72', source_name: 'Free Trade Zone (FTZ) Sabang' },
];
const good = [
  ['Free Trade Zone (FTZ) Sabang', 'Rp 10.000', '0'],
  ['Prov. Aceh', '10000', '24200'],
];

// Each row has a region with the prices of Pertalite and Dexlite.
const answerOf = (rows, date = '2026-09-02') => ({
  data: {
    data: rows.map(([province, pertalite, dexlite]) => ({
      province,
      list_price: [
        ['DEXLITE', dexlite],
        ['PERTALITE', pertalite],
        ['PERTAMAX PERTASHOP', '16200'],
        ['PERTAMINA BIOSOLAR NON SUBSIDI', '0'],
      ].map(([product, price]) => ({ product, price, updatedDate: `${date}T00:01:00.000Z` })),
    })),
  },
});

test('a price has many forms, and 0 means that the fuel is not sold', () => {
  assert.deepEqual(['24200', 'Rp 10.000', 'Rp10,000', '0'].map(readPrice), [24_200, 10_000, 10_000, null]);

  for (const bad of ['', '-', '24.2', '2420', '242000', '24200 / 25000', 'Rp 10.0000']) {
    assert.throws(() => readPrice(bad), /is not a price/, bad);
  }
});

test('a list has its date and the price of each fuel in each region', () => {
  assert.deepEqual(readList(answerOf(good), { fuels, regions }), {
    date: '2026-09-02',
    prices: { pertalite: { 11: 10_000, 11.72: 10_000 }, dexlite: { 11: 24_200, 11.72: null } },
  });
});

test('other regions or fuels than expected stop the collector', () => {
  const read = (rows, change = () => {}) => {
    const answer = answerOf(rows);

    change(answer.data.data[0]?.list_price);

    return () => readList(answer, { fuels, regions });
  };

  for (const rows of [[], good.slice(1), [good[0], good[0]], [...good, ['Prov. Baru', '10000', '24200']]]) {
    assert.throws(read(rows), /Other regions/);
  }

  for (const change of [
    (list) => list.pop(),
    (list) => list.push({ product: 'NEW', price: '1' }),
    (list) => list.splice(0, 1, list[1]),
  ]) {
    assert.throws(read(good, change), /other fuels/);
  }
});

test('a new row starts only when a price changed, and a price that is gone or jumps is not saved', () => {
  const rows = [{ from: '2026-08-01', until: '', 11: '24200', 11.72: '' }];
  const add = (prices, days = {}) =>
    addPrices(rows, { 11: 24_200, 11.72: null, ...prices }, { start: '2026-09-02', seen: '2026-08-31', ...days });

  assert.equal(add({}), rows);
  assert.deepEqual(add({ 11: 25_000, 11.72: 23_000 }), [
    { ...rows[0], until: '2026-09-01' },
    { from: '2026-09-02', until: '', 11: 25_000, 11.72: 23_000 },
  ]);
  // Nobody saw the prices for some months, or one monthly list is missing. Then they can have changed and come back.
  for (const start of ['2026-12-01', '2026-10-01']) {
    assert.equal(add({ 11: 25_000 }, { start })[0].until, '2026-08-31');
    assert.deepEqual(add({}, { start, isNewer: true }), [
      { ...rows[0], until: '2026-08-31' },
      { from: start, until: '', 11: 24_200, 11.72: null },
    ]);
  }

  // The same list has no gap, and neither has a newer one with the same prices that comes in time.
  assert.equal(add({}, { start: '2026-12-01' }), rows);
  assert.equal(add({}, { isNewer: true }), rows);
  // A second correction on the same day.
  assert.deepEqual(add({ 11: 25_000 }, { start: '2026-08-01' }), [{ ...rows[0], 11: 25_000, 11.72: null }]);
  assert.throws(() => add({ 11: null, 11.72: 23_000 }), /in 11 is gone/);
  assert.throws(() => add({ 11: 25_000 }, { start: '2026-07-31' }), /the last ones of 2026-08-01/);
  assert.throws(() => add({ 11: 50_000 }), /jumped/);
  assert.throws(() => add({ 11: 12_000 }), /jumped/);
});

test('the files change only for a good and newer list', async () => {
  const directory = `${await mkdtemp(path.join(tmpdir(), 'fuel-'))}/`;
  const read = (name) => readFile(`${directory}${name}`, 'utf8');
  const files = async () => Promise.all(['prices/pertalite.csv', 'prices/dexlite.csv', 'list.json'].map(read));
  const arrive = async (rows, date, today, checked = today) => {
    await writeFile(`${directory}source/prices.json`, JSON.stringify(answerOf(rows, date)));
    await writeFile(`${directory}source/checked.txt`, `${checked}\n`);
    await update(directory, today);
  };
  const withPrices = (pertalite, dexlite) => [good[0], ['Prov. Aceh', pertalite, dexlite]];

  await cp(new URL('../data/fuel/', import.meta.url), directory, { recursive: true });
  await writeFile(
    `${directory}fuels.csv`,
    'id,name,source_name\npertalite,Pertalite,PERTALITE\ndexlite,Dexlite,DEXLITE\n',
  );
  await writeFile(
    `${directory}regions.csv`,
    `code,source_name\n${regions.map((region) => `${region.code},${region.source_name}\n`).join('')}`,
  );
  await writeFile(`${directory}prices/pertalite.csv`, 'from,until,11,11.72\n2024-01-01,,10000,10000\n');
  await writeFile(`${directory}prices/dexlite.csv`, 'from,until,11,11.72\n2026-09-02,,24200,\n');
  await writeFile(`${directory}list.json`, '{"date":"2026-09-02","seen":"2026-09-02"}\n');

  const before = await files();

  // The first fuel is good and the second one is not.
  await assert.rejects(
    arrive(withPrices('11000', '0'), '2026-10-01', '2026-10-01'),
    /dexlite: The price in 11 is gone/,
  );
  await assert.rejects(arrive(withPrices('11000', '25000'), '2026-08-01', '2026-10-01'), /list is of 2026-08-01/);
  await assert.rejects(arrive(withPrices('11000', '25000'), '2026-10-09', '2026-10-01'), /list is of 2026-10-09/);
  // A list that starts tomorrow waits.
  await arrive(withPrices('11000', '25000'), '2026-10-02', '2026-10-01');
  assert.deepEqual(await files(), before);

  // The same list is still there, and later nothing arrives from home.
  await arrive(good, '2026-09-02', '2026-10-06', '2026-10-05');
  assert.equal(await read('list.json'), '{"date":"2026-09-02","seen":"2026-10-05"}\n');
  await assert.rejects(arrive(good, '2026-09-02', '2026-10-21', '2026-10-05'), /last checked the prices on 2026-10-05/);

  // A correction without a new date starts on the day when it arrived, not when this runs, and a new list on its own date.
  await arrive(withPrices('11000', '24200'), '2026-09-02', '2026-10-10', '2026-10-08');
  await arrive(withPrices('11000', '24200'), '2026-09-02', '2026-10-26');
  await arrive(withPrices('11000', '25000'), '2026-11-01', '2026-11-04', '2026-11-02');
  assert.deepEqual(await files(), [
    'from,until,11,11.72\n2024-01-01,2026-10-07,10000,10000\n2026-10-08,,11000,10000\n',
    'from,until,11,11.72\n2026-09-02,2026-10-31,24200,\n2026-11-01,,25000,\n',
    '{"date":"2026-11-01","seen":"2026-11-02"}\n',
  ]);

  // The list of December never arrived.
  await arrive(withPrices('11000', '25000'), '2027-01-01', '2027-01-02');
  assert.match(await read('prices/dexlite.csv'), /2026-11-01,2026-11-02,25000,\n2027-01-01,,25000,\n$/);
  await rm(directory, { recursive: true });
});
