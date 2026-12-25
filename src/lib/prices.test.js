import assert from 'node:assert/strict';
import test from 'node:test';
import { average, changeOf, fillForward, indexBefore, linkedAverage, priceSteps } from './prices.js';

test('a city keeps its last price for two weeks', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-15', '2026-12-16', '2026-12-17'];

  assert.deepEqual(fillForward([null, null, null, null, 7], dates), [null, null, null, null, 7]);
  assert.deepEqual(fillForward([5, null, null, null, 7], dates), [5, 5, 5, null, 7]);
});

test('each province counts once, and unknown prices do not count', () => {
  assert.equal(average([10, null, 20, 60], ['a', 'a', 'a', 'b']), 37.5);
  assert.equal(average([null], ['a']), null);
});

test('a new city does not look like a change of the price', () => {
  // The expensive second city joins on the last day.
  assert.deepEqual(
    linkedAverage(
      [
        [100, 110, 110],
        [null, null, 330],
      ],
      ['a', 'b'],
    ),
    [200, 220, 220],
  );
  assert.deepEqual(linkedAverage([], []), []);
});

test('a day without any city leaves a gap', () => {
  assert.deepEqual(linkedAverage([[100, null, 50]], ['a']), [100, null, 50]);
});

test('a change compares with the last survey day on or before the period', () => {
  const dates = ['2025-12-20', '2026-11-20', '2026-12-16', '2026-12-18', '2026-12-23', '2026-12-24'];

  assert.equal(indexBefore(dates, 'day'), 4);
  assert.equal(indexBefore(dates, 'week'), 2);
  assert.equal(indexBefore(dates, 'month'), 1);
  assert.equal(indexBefore(dates, 'year'), 0);
  assert.equal(indexBefore(dates.slice(1), 'year'), -1);
  assert.equal(changeOf(110, 100).toFixed(2), '0.10');
  assert.equal(changeOf(110, null), null);
});

test('the colour limits are round and rise', () => {
  const steps = priceSteps(Array.from({ length: 60 }, (_, index) => 30_000 + index * 500));

  assert.deepEqual(steps, [35_000, 40_000, 45_000, 50_000, 55_000]);
  assert.deepEqual(priceSteps([null]), []);
  assert.deepEqual(priceSteps([15_000, 15_000]), []);
});
