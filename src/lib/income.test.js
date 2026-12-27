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
  const at = (measure, code, period) => {
    const index = incomePeriods(measure).indexOf(period);
    const history = code === '00' ? incomeCountry[measure].history : null;

    return (history ?? incomeProvinces.find((province) => province.code === code)[measure].history)[index];
  };

  assert.equal(at('wage', '00', '2026-02'), 3287675);
  assert.equal(at('spending', '34', '2026'), 1913817);
  // The new provinces of Papua start in 2024.
  assert.equal(at('spending', '93', '2023'), null);
  // The table of BPS repeats the wage of February here.
  assert.equal(at('wage', '31', '2025-08'), 5903603);
  assert.ok(incomeOf('line', '34.04') > 570_000);
});

test('the wage is compared with the minimum wage of its own year', () => {
  assert.ok(minimumYear >= 2026);
  assert.equal(wageShareOf('34'), incomeProvinces.find(({ code }) => code === '34').wageShare);
  assert.ok(foodShareOf('34') < foodShareOf('53'));
});
