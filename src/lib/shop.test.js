import assert from 'node:assert/strict';
import test from 'node:test';
import { foods, load } from './data.js';
import { comparison, middle } from './shop.js';

test('the middle of an odd and an even number of differences', () => {
  assert.equal(middle([0.3, -0.1, 0.2]), 0.2);
  assert.equal(middle([4, 1, 2, 3]), 2.5);
});

test('every product belongs to a food, and every price has its amount', () => {
  const ids = foods.map(({ id }) => id);

  assert.ok(comparison.every(({ food }) => food));

  for (const { food, amount, price } of load('shop/prices')) {
    assert.ok(ids.includes(food) && Number(amount) > 0 && Number(price) > 0, food);
  }
});
