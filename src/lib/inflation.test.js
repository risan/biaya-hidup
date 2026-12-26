import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseCsv } from './csv.js';
import { linked, yearlyFromMonthly } from './inflation-math.js';
import {
  costSinceJanuary,
  COUNTRY,
  groups,
  inflationHistory,
  inflationPlaceOf,
  inflationPlaces,
  inflationSeries,
  latestInflation,
  month,
  months,
} from './inflation.js';
import { provinces, regencies } from './data.js';
import { places } from './ministry.js';

test('changes by month add up over a year, and a missing month gives no number', () => {
  assert.equal(linked([10, 10]).toFixed(2), '21.00');
  assert.equal(linked([10, null]), null);

  const yearly = yearlyFromMonthly([null, ...Array(12).fill(1), -5]);

  assert.deepEqual([yearly.length, yearly[11]], [14, null]);
  assert.equal(yearly[12].toFixed(2), '12.68');
  assert.equal(yearly[13].toFixed(2), '5.99');
});

test('no month is missing since 1979', () => {
  const next = (date) => (date.endsWith('12') ? `${Number(date.slice(0, 4)) + 1}-01` : null);

  assert.equal(months[0], '1979-01');
  months.slice(1).forEach((date, index) => {
    const before = months[index];

    assert.equal(date, next(before) ?? `${before.slice(0, 5)}${String(Number(before.slice(5)) + 1).padStart(2, '0')}`);
  });
  assert.ok(!inflationSeries(COUNTRY).monthly.includes(null));
});

test('each December has the official number, also when the months do not add up to it', () => {
  const inDecember = (year) => inflationSeries(COUNTRY).yearly[months.indexOf(`${year}-12`)];

  // The years with the largest difference, and one without.
  assert.deepEqual([1998, 2008, 2010, 2022].map(inDecember), [77.63, 11.06, 6.96, 5.51]);
});

test('our own numbers for Indonesia are as close to the official ones as the site says', () => {
  const { monthly } = inflationSeries(COUNTRY);
  const calculated = yearlyFromMonthly(monthly);
  const official = parseCsv(readFileSync('data/inflation/yearly.csv', 'utf8'));
  const limits = { 2008: 0.7, 2010: 0.5 };

  for (const { date, '00': percent } of official.filter((row) => row.date > '1999' && row.date < '2024')) {
    const difference = Math.abs(calculated[months.indexOf(date)] - Number(percent));

    assert.ok(difference < (limits[date.slice(0, 4)] ?? 0.1), `${date}: ${difference}`);
  }
});

test('every file has the newest month, with a number for each place and province', () => {
  const codes = [COUNTRY, ...inflationPlaces.map(({ code }) => code)];
  const everywhere = [...codes, ...provinces.map(({ code }) => code)];

  for (const [file, expected] of [
    ['monthly', everywhere],
    ['yearly', everywhere],
    ...groups.map(({ id }) => [`groups/${id}`, codes]),
  ]) {
    const last = parseCsv(readFileSync(`data/inflation/${file}.csv`, 'utf8')).at(-1);

    assert.equal(last.date, month, file);
    assert.deepEqual(
      expected.filter((code) => !last[code]),
      [],
      file,
    );
  }
});

test('all 150 places have a page on this site, and Jakarta is one place', () => {
  assert.equal(inflationPlaces.length, 150);

  for (const place of inflationPlaces) {
    assert.ok(
      places.some(({ slug }) => slug === place.page),
      place.name,
    );
  }

  const place = (name) => inflationPlaceOf(regencies.find((region) => region.name === name));

  assert.equal(place('Jakarta Selatan').name, 'Jakarta');
  assert.equal(place('Bandung').code, '32.73');
  assert.equal(place('Kab. Asmat'), undefined);
  assert.equal(Object.values(latestInflation('32.73').groups).filter(Number.isFinite).length, groups.length);
});

test('a history starts at the first number, and the cost of a year only counts the months after January', () => {
  assert.equal(inflationHistory(COUNTRY).dates[0], '1979-01');
  assert.notEqual(inflationHistory('11.04').inflation.monthly[0], null);

  const cost = costSinceJanuary();
  const january = months.indexOf('2024-01');
  const expected = 1 + linked(inflationSeries(COUNTRY).monthly.slice(january + 1)) / 100;

  assert.equal(cost[2024], Number(expected.toFixed(4)));
  assert.ok(cost[1980] > cost[1990] && cost[1990] > cost[2020]);
});
