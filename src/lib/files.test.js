// The files that people download, made from the real data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseCsv } from './csv.js';
import { cities, DATA_DATE, dates, foods, foodSeries } from './data.js';
import { foodCsv } from './downloads.js';
import { history, latestPrices } from './latest.js';

test('a typing error of the source stays in the CSV, and is not in the JSON', () => {
  const { code } = cities.find(({ slug }) => slug === 'watampone');
  const day = '2024-03-29';

  assert.equal(parseCsv(foodCsv('daging-sapi-2')).find(({ date }) => date === day)[code], '660000');
  assert.equal(history(code).foods['daging-sapi-2'][dates.indexOf(day)], null);
});

test('a CSV has the numbers of the source, and our average beside the official one', () => {
  const { id } = foods[0];
  const source = parseCsv(readFileSync(`data/retail/${id}/${DATA_DATE.slice(0, 4)}.csv`, 'utf8')).at(-1);
  const { average, ...row } = parseCsv(foodCsv(id)).at(-1);
  const known = (values) => Object.fromEntries(Object.entries(values).filter(([, value]) => value));

  assert.deepEqual(known(row), known(source));
  assert.equal(Number(average), Math.round(foodSeries(id).national[dates.indexOf(row.date)]));
});

test('the newest average is the same number in both JSON files', () => {
  const latest = latestPrices();
  const { foods: averages } = history('');

  for (const { id } of foods) {
    assert.equal(latest.foods[id].average.price, averages[id].at(-1), id);
  }
});
