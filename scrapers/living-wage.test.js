import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRow, rowOf } from './living-wage.js';

test('a city has its middle price of the month', () => {
  const days = new Map([
    ['2026-11-02', { 32.73: 10_000 }],
    ['2026-11-03', { 32.73: 12_000, 32.75: 9_000 }],
    // A typing error.
    ['2026-11-04', { 32.73: 120_000 }],
  ]);

  assert.deepEqual(rowOf(days, ['32.73', '32.75', '32.76']), { 32.73: 12_000, 32.75: 9_000, 32.76: '' });
});

test('a month with few cities, or with other prices than before, is not saved', () => {
  const row = (count, price) => Object.fromEntries(Array.from({ length: count }, (_, index) => [index, price]));
  const texts = (count, price) => row(count, String(price));

  checkRow('tempe', row(400, 12_000));
  checkRow('tempe', row(400, 15_000), texts(400, 12_000));
  assert.throws(() => checkRow('tempe', { ...row(300, 12_000), 999: '' }), /Only 300 cities/);
  assert.throws(() => checkRow('tempe', row(400, 24_000), texts(400, 12_000)), /2.00 times/);
  assert.throws(() => checkRow('tempe', row(400, 6_000), texts(400, 12_000)), /0.50 times/);
});
