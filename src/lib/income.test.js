import assert from 'node:assert/strict';
import test from 'node:test';
import { regencies } from './data.js';
import {
  foodShareOf,
  incomeCountry,
  incomeOf,
  incomePeriods,
  incomeProvinces,
  minimumYear,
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
