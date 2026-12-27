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

test('a month with few cities, without a province, or with other prices than before, is not saved', () => {
  // 40 provinces, each with 10 places.
  const row = (price, count = 400) =>
    Object.fromEntries(
      Array.from({ length: 400 }, (_, index) => [
        `${10 + Math.floor(index / 10)}.${index % 10}`,
        index < count ? price : '',
      ]),
    );
  const saved = Object.fromEntries(Object.entries(row(12_000)).map(([code, price]) => [code, String(price)]));

  checkRow('tempe', row(12_000));
  checkRow('tempe', row(15_000), saved);
  assert.throws(() => checkRow('tempe', row(12_000, 300)), /Only 300 cities/);
  assert.throws(() => checkRow('tempe', row(12_000, 390)), /Province 49 has no normal price/);
  assert.throws(() => checkRow('tempe', row(24_000), saved), /2.00 times .* --accept tempe/);
  assert.throws(() => checkRow('tempe', row(6_000), saved), /0.50 times/);
  checkRow('tempe', row(24_000), saved, true);
});
