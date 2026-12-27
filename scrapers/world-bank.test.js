import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readShares } from './world-bank.js';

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

test('an answer with other numbers is not saved', () => {
  assert.throws(() => readShares(answers({ high: rowsOf(8, [0.9, 0.8, 0.7]) })), /Unexpected row/);
  assert.throws(() => readShares(answers({ high: rowsOf(8.3, [0.9, 81.94, 77.5]) })), /Unexpected row/);
  assert.throws(() => readShares(answers({ high: rowsOf(8.3, [0.9, 0.8]) })), /do not follow/);
  assert.throws(() => readShares(answers({ low: rowsOf(3, [0.1], 2016) })), /do not follow/);
  assert.throws(() => readShares(answers({ high: rowsOf(8.3, [0.9, 0.25, 0.24]) })), /fewer people/);
  assert.throws(() => readShares(answers({ low: rowsOf(3, [0.2, 0.1, 0.04]) })), /twice as high or low/);
});
