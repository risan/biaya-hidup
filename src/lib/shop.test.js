import assert from 'node:assert/strict';
import test from 'node:test';
import { dates, foods, foodSeries } from './data.js';
import { compare, comparison, completeDay, median, SHOP_DATE, SURVEY_DATE } from './shop.js';
import { load } from './survey.js';

test('the price of a pack becomes a price per kg', () => {
  const { shop, difference } = compare({ unit: 'kg' }, { amount: '0.2', price: '22000' }, 100_000);

  assert.equal(shop, 110_000);
  assert.ok(Math.abs(difference - 0.1) < 1e-9);
});

test('there is no difference without a price, or when the unit of the survey is unclear', () => {
  assert.deepEqual(compare({ unit: 'kg' }, { amount: '1', price: '' }, 100), { shop: null, difference: null });
  assert.deepEqual(compare({ unit: 'liter' }, { amount: '1', price: '100' }, 100), { shop: 100, difference: null });
});

test('the median of an odd and an even number of differences', () => {
  assert.equal(median([0.3, -0.1, 0.2]), 0.2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
});

test('the page has a day with every product, and the last survey in Jakarta before it', () => {
  const reported = dates.filter((date, index) =>
    foods.some(({ id }) => foodSeries(id).raw.get('31.71')[index] !== null),
  );

  assert.ok(SHOP_DATE);
  assert.equal(SURVEY_DATE, reported.filter((date) => date <= SHOP_DATE).at(-1));

  for (const { food, survey } of comparison) {
    assert.equal(survey, foodSeries(food.id).filled.get('31.71')[dates.indexOf(SURVEY_DATE)], food.id);
  }

  assert.ok(load('shop/prices').every(({ amount }) => Number(amount) > 0));
});

test('a day without every product is not shown', () => {
  const items = [
    { food: 'a', sku: '1' },
    { food: 'b', sku: '2' },
  ];
  const day = (date, ...found) => found.map((item) => ({ date, ...item }));
  const rows = [...day('2026-12-26', ...items), ...day('2026-12-27', ...items), ...day('2026-12-28', items[0])];

  assert.equal(completeDay(items, rows), '2026-12-27');
  assert.equal(completeDay([items[0], { food: 'b', sku: '3' }], rows), undefined);
});
