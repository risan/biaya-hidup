import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ADULT_KCAL,
  countAdults,
  DIET_KCAL,
  familyNeed,
  fillPrices,
  gramsOf,
  livingWage,
  median,
} from './living-wage-steps.js';
import { dietFoods, livingCountry, livingWageOf } from './living-wage.js';
import { places } from './ministry.js';

test('the foods have the energy of the healthy diet', () => {
  const kcal = dietFoods.reduce((total, food) => total + food.kcal, 0);
  // What a person eats of the food that they buy.
  const eaten = dietFoods.reduce(
    (total, food) => total + (((gramsOf(food) * food.edible) / 100) * food.energy) / 100,
    0,
  );

  assert.equal(Math.round(kcal), DIET_KCAL);
  // The page shows whole grams.
  assert.ok(Math.abs(eaten - ADULT_KCAL) < 10, `${eaten} kcal`);
});

test('a family needs the food of 3 adults for a month, and that is 45% of all', () => {
  // 1,165 kcal become 1,500: 500 grams, of which half can be eaten, so 1 kg.
  const food = { kcal: 1165, energy: 300, edible: 50, unitKg: 1 };
  const { costs, day, food: month, total } = livingWage([food, { ...food, unitKg: 0.5 }], [10_000, 10_000]);

  assert.deepEqual(costs, [10_000, 20_000]);
  assert.equal(day, 30_000);
  assert.equal(month, 2_737_500);
  assert.equal(total, 6_080_000);
  // The page about a salary has families of other sizes.
  assert.deepEqual(familyNeed(day, countAdults(2, 2)), { food: month, total });
  assert.deepEqual(familyNeed(day, countAdults(1, 1)), { food: 1_368_750, total: 3_040_000 });
});

const place = (code, price) => ({ code, provinceCode: code.slice(0, 2), price });

test('a place without a normal price gets the middle price of its province', () => {
  const filled = fillPrices([
    place('11.01', 10_000),
    place('11.02', 12_000),
    place('11.03', 11_000),
    place('11.04', null),
    place('11.05', 110_000),
    place('11.06', 1_100),
  ]);

  assert.deepEqual(filled.get('11.02'), { price: 12_000, isOwn: true });

  for (const code of ['11.04', '11.05', '11.06']) {
    assert.deepEqual(filled.get(code), { price: 11_000, isOwn: false }, code);
  }

  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('a mistake does not decide what is normal in a province with few prices', () => {
  const others = [place('11.01', 13_000), place('11.02', 14_000), place('11.03', 13_500), place('11.04', 13_400)];
  const filled = fillPrices([...others, place('21.01', 13_400), place('21.02', 134_000), place('21.03', null)]);

  assert.deepEqual(filled.get('21.01'), { price: 13_400, isOwn: true });
  assert.deepEqual(filled.get('21.02'), { price: 13_400, isOwn: false });
  assert.deepEqual(filled.get('21.03'), { price: 13_400, isOwn: false });
  assert.throws(() => fillPrices([...others, place('21.02', 134_000)]), /Province 21 has no normal price/);
  assert.throws(() => fillPrices([...others, place('21.02', null)]), /Province 21 has no normal price/);
});

test('real high prices in a province with few prices are normal', () => {
  const others = [place('11.01', 11_000), place('11.02', 10_000), place('11.03', 10_000)];
  const filled = fillPrices([...others, place('95.01', 50_000), place('95.02', 45_000), place('95.03', null)]);

  assert.deepEqual(filled.get('95.01'), { price: 50_000, isOwn: true });
  assert.deepEqual(filled.get('95.03'), { price: 47_500, isOwn: false });
});

test('each place has a number that can be true', () => {
  const totals = places.map(({ code }) => livingWageOf(code).total);

  assert.ok(Math.min(...totals) > 2_000_000 && Math.max(...totals) < 40_000_000);
  assert.ok(livingCountry.total > 5_000_000 && livingCountry.total < 12_000_000);
});
