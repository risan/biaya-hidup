import assert from 'node:assert/strict';
import test from 'node:test';
import { regencies } from './data.js';
import {
  foodShareOf,
  incomeCountry,
  incomeHistory,
  incomeOf,
  incomePeriods,
  incomeProvinces,
  minimumYear,
  smallerFrom,
  wageShareOf,
  WORLD_BANK_LINE,
  worldBankShares,
} from './income.js';

test('every province has all numbers, and every city and regency its poverty line', () => {
  assert.equal(incomeProvinces.length, 38);

  for (const { name, wage, spending, line, poor, wageShare, foodShare, cities } of [
    ...incomeProvinces,
    incomeCountry,
  ]) {
    assert.ok(
      [wage, spending, line, poor].every(({ value }) => value > 0),
      name,
    );
    assert.ok(foodShare > 0.3 && foodShare < 0.8, name);
    assert.ok(name === undefined || (wageShare > 0.5 && cities.every((city) => city.line > 0 && city.poor > 0)), name);
  }

  assert.equal(incomeProvinces.flatMap(({ cities }) => cities).length, regencies.length);
});

test('the numbers are those of BPS', () => {
  const at = (measure, code, period) =>
    [incomeCountry, ...incomeProvinces].find((item) => item.code === code)[measure].history[
      incomePeriods(measure).indexOf(period)
    ];

  assert.equal(at('wage', '00', '2026-02'), 3287675);
  assert.equal(at('spending', '34', '2026'), 1913817);
  assert.equal(at('poor', '00', '2026'), 8.07);
  // The new provinces of Papua start in 2024.
  assert.equal(at('spending', '93', '2023'), null);
  // The table of BPS repeats the wage of February here.
  assert.equal(at('wage', '31', '2025-08'), 5903603);
  assert.ok(incomeOf('line', '34.04') > 570_000);
});

test('every province, city and regency has its unemployed and its index of human development', () => {
  const places = [incomeCountry, ...incomeProvinces];
  const cities = incomeProvinces.flatMap((province) => province.cities);

  for (const { name, unemployment, hdi } of places) {
    assert.ok(unemployment.value > 0 && unemployment.value < 40, name);
    assert.ok(hdi.value > 20 && hdi.value < 100, name);
  }

  // Some regencies of the highlands of Papua have no unemployed at all.
  assert.ok(
    cities.every(({ unemployment }) => Number.isFinite(unemployment) && unemployment >= 0 && unemployment < 40),
  );
  assert.ok(cities.every(({ hdi }) => hdi > 20 && hdi < 100));
});

test('the unemployed and the index are those of BPS, without the years before the current method', () => {
  const at = (measure, code, year) => incomeHistory(measure, code)[incomePeriods(measure).indexOf(year)];

  assert.equal(incomePeriods('unemployment')[0], '2018');
  assert.equal(incomePeriods('hdi')[0], '2020');
  assert.equal(at('unemployment', '00', '2025'), 4.85);
  assert.equal(at('unemployment', '34.04', '2025'), 4.07);
  assert.equal(at('hdi', '00', '2024'), 75.02);
  assert.equal(at('hdi', '34.04', '2024'), 85.71);
  // BPS has these two only under the number that the regency had before the split of Papua.
  assert.ok(at('hdi', '96.01', '2020') > 50);
  // The new provinces of Papua start later.
  assert.equal(at('unemployment', '93', '2023'), null);
  assert.equal(at('hdi', '93', '2021'), null);
});

test('the numbers of Papua and West Papua before the split are those of a larger area', () => {
  for (const code of ['91', '92']) {
    const firstSmaller = (measure) => incomePeriods(measure)[smallerFrom(measure, code)];

    assert.deepEqual(['wage', 'spending', 'line', 'poor', 'unemployment', 'hdi'].map(firstSmaller), [
      '2024-02',
      '2024',
      '2024',
      '2024',
      '2024',
      '2022',
    ]);
  }

  const papua = incomeProvinces.find(({ code }) => code === '91');

  assert.equal(papua.hdi.smallerFrom, smallerFrom('hdi', '91'));
  assert.equal(smallerFrom('hdi', '93'), 0);
  assert.equal(smallerFrom('hdi', '00'), 0);
});

test('the World Bank has more people below its line than BPS', () => {
  const { year, share } = worldBankShares.at(-1);

  assert.ok(Number(year) >= WORLD_BANK_LINE.year);
  assert.ok(share > incomeCountry.poor.value && share < 100);
  assert.equal(WORLD_BANK_LINE.rupiah, 1_550_000);
});

test('the wage is compared with the minimum wage of its own year', () => {
  assert.ok(minimumYear >= 2026);
  assert.equal(wageShareOf('34'), incomeProvinces.find(({ code }) => code === '34').wageShare);
  assert.ok(foodShareOf('34') < foodShareOf('53'));
});
