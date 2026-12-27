import assert from 'node:assert/strict';
import test from 'node:test';
import { differenceOf, differenceText, filledShare } from './versus.js';

const city = (changes) => ({
  province: 'Jawa Barat',
  hasFood: true,
  hasLpg: true,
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
  assert.equal(compare('lpg'), '0.20');
  assert.equal(compare('lpg', { hasLpg: false }), undefined);
  assert.equal(differenceOf({ hasDifference: true }, [city(), city()], [100, null]), null);
  assert.equal(differenceOf({}, [city(), city()], [100, 120]), null);
});

test('the part of the food with a price of the province is by cost, in whole percents', () => {
  assert.equal(filledShare([60, 19, 21], [true, true, false]), 0.21);
  assert.equal(filledShare([797, 203], [true, false]), 0.2);
  assert.equal(filledShare([1, 2], [true, true]), 0);
});

test('the sentence has the direction and the size of the difference', () => {
  const texts = { more: '{share} more', less: '{share} less', same: 'same', unsure: 'unsure' };
  const textOf = (difference) => differenceText(texts, difference, 'en');

  assert.deepEqual([0.2, -0.126, 0.004, null].map(textOf), ['20% more', '13% less', 'same', 'unsure']);
  assert.equal(differenceText({ more: '', less: '', same: '' }, null, 'en'), '');
});
