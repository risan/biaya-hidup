import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isUnusual,
  rent,
  school,
  transport,
  waterCompanyOf,
  waterMiddle,
  waterOf,
  waterPlaces,
  waterYear,
} from './city-prices.js';
import { places } from './ministry.js';

const placeOf = (code) => places.find((place) => place.code === code);

for (const [name, { places: withPrices, middle, year }, { since, fewest, min, max }] of [
  ['rent', rent, { since: 2025, fewest: 150, min: 50_000, max: 20_000_000 }],
  ['school', school, { since: 2025, fewest: 130, min: 5000, max: 20_000_000 }],
  ['transport', transport, { since: 2025, fewest: 70, min: 1000, max: 100_000 }],
  [
    'water',
    { places: waterPlaces, middle: waterMiddle, year: waterYear },
    { since: 2023, fewest: 380, min: 1000, max: 20_000 },
  ],
]) {
  test(`the prices of ${name} are possible, and the middle is in the middle`, () => {
    assert.ok(year >= since);

    for (const [kind, half] of Object.entries(middle)) {
      const values = withPrices.map((place) => place.values[kind]).filter((value) => value !== null);

      assert.ok(values.length >= fewest, `${kind}: ${values.length}`);
      assert.ok(values.every((value) => value >= min && value <= max));
      // Places can have the same price.
      assert.ok(values.filter((value) => value > half + 1).length <= values.length / 2);
      assert.ok(values.filter((value) => value < half - 1).length <= values.length / 2);
    }
  });
}

test('the cities of Jakarta share one price, and a place outside the survey has none', () => {
  assert.deepEqual(rent.valuesOf(placeOf('31.71')), rent.valuesOf(placeOf('31.74')));
  assert.ok(school.valuesOf(placeOf('31.71')).sd);
  assert.equal(rent.valuesOf(placeOf('32.01')), undefined);
});

test('a price far from the middle is unusual', () => {
  assert.deepEqual(
    [null, 19, 20, 100, 500, 501].map((value) => isUnusual(value, 100)),
    [false, true, false, false, false, true],
  );
});

test('a water company can serve two places, and some places have none', () => {
  // Lombok Barat and Mataram.
  assert.equal(waterCompanyOf(placeOf('52.01')), waterCompanyOf(placeOf('52.71')));
  assert.equal(waterOf(placeOf('52.01')), waterOf(placeOf('52.71')));
  // The company of Batam does not belong to a city or province.
  assert.equal(waterOf(placeOf('21.71')), null);
});
