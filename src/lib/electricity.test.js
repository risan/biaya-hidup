import assert from 'node:assert/strict';
import test from 'node:test';
import { currentPrices, electricityRows, lowestBill, POWERS } from './electricity.js';

test('every power has a price, and more power never costs less per kWh', () => {
  for (const row of electricityRows) {
    const prices = POWERS.map(({ id }) => Number(row[id]));

    assert.ok(prices.every((price) => price > 0));
    assert.deepEqual(
      prices,
      prices.toSorted((a, b) => a - b),
    );
    assert.ok(row.from < row.until && row.url.startsWith('https://'));
  }
});

test('the prices of the quarter count until the next ones start', () => {
  const next = { ...electricityRows[0], from: '2027-01-01', until: '2027-03-31', 1300: '1500' };
  const rows = [electricityRows[0], next];

  assert.equal(currentPrices(rows, '2026-12-31').prices['1300'], 1444.7);
  assert.equal(currentPrices(rows, '2027-01-01').prices['1300'], 1500);
  assert.equal(currentPrices(rows, '2027-03-31').isOld, false);
  assert.equal(currentPrices(rows, '2027-04-01').isOld, true);
});

test('the lowest bill is 40 hours at full power', () => {
  assert.equal(Math.round(lowestBill(1300, 1444.7)), 75_124);
});
