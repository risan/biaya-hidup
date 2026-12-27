import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkChanges, readShares } from './world-bank.js';

const rowsOf = (line, headcounts, first = 2014) =>
  headcounts.map((headcount, index) => ({
    country_code: 'IDN',
    reporting_level: 'national',
    reporting_year: first + index,
    poverty_line: line,
    is_interpolated: false,
    headcount,
  }));
const answers = (changes = {}) =>
  Object.values({
    low: rowsOf(3, [0.2, 0.1, 0.09]),
    middle: rowsOf(4.2, [0.4, 0.3, 0.28]),
    high: rowsOf(8.3, [0.9, 0.8194, 0.77534]),
    ...changes,
  });

test('each year since 2015 has the share below each line', () => {
  assert.deepEqual(readShares(answers()), [
    [2015, 10, 30, 81.94],
    [2016, 9, 28, 77.53],
  ]);
});

test('an answer with other rows is not saved', () => {
  for (const change of [
    { poverty_line: 8 },
    { country_code: 'IND' },
    { reporting_level: 'urban' },
    { is_interpolated: true },
    { headcount: 81.94 },
    { headcount: null },
  ]) {
    const high = rowsOf(8.3, [0.9, 0.8, 0.7]).map((row) => ({ ...row, ...change }));

    assert.throws(() => readShares(answers({ high })), /Unexpected row/, JSON.stringify(change));
  }

  assert.throws(() => readShares(answers({ high: rowsOf(8.3, [0.9, 0.8]) })), /Not each line has a share for 2016/);
  assert.throws(() => readShares(answers({ low: rowsOf(3, [0.2, 0.1]) })), /Not each line has a share for 2016/);
  assert.throws(() => readShares(answers({ low: rowsOf(3, [0.1], 2016) })), /for 2015/);
  assert.throws(() => readShares(answers({ high: rowsOf(8.3, [0.9, 0.25, 0.24]) })), /fewer people/);
});

test('only small changes are saved', () => {
  const saved = [
    [2024, 5.39, 19.75, 68.12],
    [2025, 3.69, 15.53, 64.09],
  ];
  const check = (rows, thisYear = 2026) => checkChanges(saved, rows, thisYear);

  // Half of a small share is a normal step.
  check([...saved, [2026, 1.8, 13.1, 61.5]]);
  check([saved[0], [2025, 3.7, 15.6, 64.3]]);
  assert.throws(() => check(saved.map(([year, low, middle, high]) => [year, low, middle, high - 30])), /2024 has 38/);
  assert.throws(() => check([saved[0], [2025, 3.69, 15.53, 99]]), /2025 has 99% for the line of 8.3/);
  assert.throws(() => check([...saved, [2026, 3, 14, 50]]), /2026 has 50%/);
  assert.throws(() => check([saved[0]]), /newest year is 2024/);
  assert.throws(() => check([]), /newest year is 0/);
  assert.throws(() => check(saved, 2028), /nothing newer than 2025/);
  // Somebody saved a large step by hand.
  checkChanges([...saved, [2026, 3, 14, 50]], [...saved, [2026, 3, 14, 50]], 2026);
});
