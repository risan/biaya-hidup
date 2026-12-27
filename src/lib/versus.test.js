import assert from 'node:assert/strict';
import test from 'node:test';
import { differenceOf, differenceText, hasEnoughPrices } from './versus.js';

const city = (changes) => ({
  province: 'Jawa Barat',
  hasFood: true,
  minimum: { year: 2026, isSure: true },
  ...changes,
});
const compare = (scope, one, other) =>
  differenceOf({ scope, hasDifference: true }, [city(one), city(other)], [100, 120])?.toFixed(2);

test('two cities have no difference when their numbers do not say it', () => {
  assert.equal(compare(undefined), '0.20');
  assert.equal(compare('province', {}, { province: 'Banten' }), '0.20');
  assert.equal(compare('province'), undefined);
  assert.equal(compare('minimum'), '0.20');
  assert.equal(compare('minimum', {}, { minimum: { year: 2027, isSure: true } }), undefined);
  assert.equal(compare('minimum', { minimum: { year: 2026, isSure: false } }), undefined);
  assert.equal(compare('food'), '0.20');
  assert.equal(compare('food', {}, { hasFood: false }), undefined);
  assert.equal(differenceOf({ hasDifference: true }, [city(), city()], [100, null]), null);
  assert.equal(differenceOf({}, [city(), city()], [100, 120]), null);
});

test('a food basket needs prices of the city itself for most of its cost', () => {
  assert.ok(hasEnoughPrices([80, 20], [true, false]));
  assert.ok(!hasEnoughPrices([79, 21], [true, false]));
});

test('the sentence has the direction and the size of the difference', () => {
  const texts = { more: '{share} more', less: '{share} less', same: 'same', unsure: 'unsure' };
  const textOf = (difference) => differenceText(texts, difference, 'en');

  assert.deepEqual([0.2, -0.126, 0.004, null].map(textOf), ['20% more', '13% less', 'same', 'unsure']);
  assert.equal(differenceText({ more: '', less: '', same: '' }, null, 'en'), '');
});
