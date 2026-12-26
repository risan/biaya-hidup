import assert from 'node:assert/strict';
import test from 'node:test';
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
  months,
} from './inflation.js';
import { regencies } from './data.js';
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

test('our changes in a year before 2024 are close to the published ones', () => {
  const inDecember = (year) => inflationSeries(COUNTRY).yearly[months.indexOf(`${year}-12`)];

  // The numbers in the press releases of BPS.
  for (const [year, published] of [
    [2013, 8.38],
    [2019, 2.72],
    [2022, 5.51],
    [2023, 2.61],
  ]) {
    assert.ok(Math.abs(inDecember(year) - published) < 0.05, `${year}: ${inDecember(year)}`);
  }
});

test('all 150 places have a page on this site and the newest numbers, and Jakarta is one place', () => {
  assert.equal(inflationPlaces.length, 150);

  for (const place of inflationPlaces) {
    assert.ok(
      places.some(({ slug }) => slug === place.slug),
      place.name,
    );
    assert.equal(typeof latestInflation(place.code).yearly, 'number', place.name);
  }

  const place = (name) => inflationPlaceOf(regencies.find((region) => region.name === name));

  assert.equal(place('Jakarta Selatan').name, 'Jakarta');
  assert.equal(place('Bandung').code, '32.73');
  assert.equal(place('Kab. Asmat'), undefined);
  assert.equal(Object.keys(latestInflation('32.73').groups).length, groups.length);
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
