// The files that people download, made from the real data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseCsv } from './csv.js';
import { bank, cities, DATA_DATE, dates, foods, foodSeries } from './data.js';
import { cityWageCsv, foodCsv, INCOME_FILES, incomeCsv, wageCsv } from './downloads.js';
import { history, latestPrices } from './latest.js';
import { ministry } from './ministry.js';

test('a typing error of the source stays in the CSV, and is not in the JSON', () => {
  const { code } = cities.find(({ slug }) => slug === 'watampone');
  const day = '2024-03-29';

  assert.equal(parseCsv(foodCsv(bank, 'daging-sapi-2')).find(({ date }) => date === day)[code], '660000');
  assert.equal(history(bank, code).foods['daging-sapi-2'][dates.indexOf(day)], null);
});

test('a CSV has the numbers of the source, and our average beside the official one', () => {
  const { id } = foods[0];
  const source = parseCsv(readFileSync(`data/retail/${id}/${DATA_DATE.slice(0, 4)}.csv`, 'utf8')).at(-1);
  const { average, ...row } = parseCsv(foodCsv(bank, id)).at(-1);
  const known = (values) => Object.fromEntries(Object.entries(values).filter(([, value]) => value));

  assert.deepEqual(known(row), known(source));
  assert.equal(Number(average), Math.round(foodSeries(id).national[dates.indexOf(row.date)]));
});

test('the newest average is the same number in both JSON files', () => {
  for (const survey of [bank, ministry]) {
    const latest = latestPrices(survey);
    const { foods: averages } = history(survey, null);

    for (const { id } of survey.foods) {
      assert.equal(latest.foods[id].average.price, averages[id].at(-1), id);
    }
  }
});

test('the wages have a column for each province and a row for each year', () => {
  const rows = parseCsv(wageCsv());

  assert.equal(Object.keys(rows[0]).length, 39);
  assert.deepEqual(
    rows.map(({ year }) => Number(year)),
    rows.map((_, index) => 2016 + index),
  );
});

test('each file about income has its own numbers', () => {
  const numberOf = (file, year) => parseCsv(incomeCsv(file)).find(({ date }) => date === year)['34'];

  const { 'bank-dunia': worldBank, ...fromBps } = INCOME_FILES;

  assert.equal(worldBank, 'world-bank');
  assert.match(incomeCsv('bank-dunia'), /^year,usd_3\.00,usd_4\.20,usd_8\.30\n2015,/);
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(fromBps).map((file) => [file, numberOf(file, file === 'upah' ? '2025-02' : '2025')]),
    ),
    {
      upah: '2914645',
      pengeluaran: '1843212',
      makanan: '766284',
      'garis-kemiskinan': '626363',
      'penduduk-miskin': '10.23',
      pengangguran: '3.46',
      ipm: '82.48',
    },
  );
});

test('only the survey of Bank Indonesia has an official average', () => {
  const header = (survey) => foodCsv(survey, 'telur-ayam').split('\n')[0].split(',').slice(0, 4);

  assert.deepEqual(header(bank), ['date', 'average', 'official', '11.05']);
  assert.deepEqual(header(ministry), ['date', 'average', '11.01', '11.02']);
});

test('each city wage has the decision that it comes from', () => {
  const rows = parseCsv(cityWageCsv());

  assert.ok(rows.every(({ name, province, wage, url }) => name && province && wage !== '0' && url));

  const decisionIn2027 = (wanted) => rows.find(({ year, code }) => year === '2027' && code === wanted).decision;

  // Riau and Medan come from news, so they have no number. Makassar has its decision, and news names Bulukumba.
  assert.deepEqual(['14.71', '12.71', '73.71', '73.02'].map(decisionIn2027), ['', '', '1991/XI/Tahun 2026', '']);
  assert.deepEqual(
    rows
      .filter(({ year, code }) => year === '2026' && code === '35.78')
      .map(({ name, wage, decision }) => [name, wage, decision]),
    [['Kota Surabaya', '5288796', '100.3.3.1/937/013/2025']],
  );

  const wageIn2026 = (wanted) => rows.find(({ year, code }) => year === '2026' && code === wanted)?.wage;

  // Ogan Ilir and Takalar have no wage of their own, and nobody says whether Hulu Sungai Utara has one.
  assert.deepEqual(['16.10', '73.05', '63.08'].map(wageIn2026), ['', '', undefined]);
});
