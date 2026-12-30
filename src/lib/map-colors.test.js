import assert from 'node:assert/strict';
import test from 'node:test';
import { changeColor, changeColors, numberColors, priceColor, priceColors, inflationColor } from './map-colors.js';

test('a higher price has a stronger colour', () => {
  const limits = [20_000, 30_000];
  const colors = priceColors(limits, 'light');

  assert.equal(colors.length, 3);
  assert.equal(priceColor(19_999, limits, 'light'), colors[0]);
  assert.equal(priceColor(20_000, limits, 'light'), colors[1]);
  assert.equal(priceColor(45_000, limits, 'light'), colors[2]);
});

test('a place without a number has no colour, and 0 has the lowest one', () => {
  const places = [
    ['94.05', 0],
    ['31', null],
    ['32', undefined],
    ['33', Number.NaN],
  ];

  for (const theme of ['light', 'dark']) {
    assert.deepEqual(numberColors(places, [2, 3], theme), { 94.05: priceColors([2, 3], theme)[0] });
  }
});

test('a small change is grey, and a rise and a fall have their own sides', () => {
  const colors = changeColors('light');

  assert.equal(changeColor(0.001, 'week', 'light'), colors[3]);
  assert.equal(changeColor(-0.001, 'week', 'light'), colors[3]);
  assert.equal(changeColor(0.05, 'week', 'light'), colors[5]);
  assert.equal(changeColor(-0.5, 'week', 'light'), colors[0]);
});

test('grey is the target of Bank Indonesia, with both of its ends', () => {
  const [grey, below, above] = [2.5, 1, 4].map((percent) => inflationColor(percent, 'light'));

  assert.equal(inflationColor(1.5, 'light'), grey);
  assert.equal(inflationColor(3.5, 'light'), grey);
  assert.equal(inflationColor(1.49, 'light'), below);
  assert.equal(inflationColor(3.51, 'light'), above);
  assert.equal(new Set([-2, -0.5, 1, 2, 4, 6, 8].map((percent) => inflationColor(percent, 'dark'))).size, 7);
});
