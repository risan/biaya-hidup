import assert from 'node:assert/strict';
import test from 'node:test';
import { provinces } from './data.js';
import { wageOf, provinceWages, wageYear } from './wages.js';

test('every province has a wage of the newest year, from the highest to the lowest', () => {
  assert.equal(provinceWages.length, provinces.length);
  assert.ok(
    provinceWages.every(({ history, wage }) => history.at(-1).year === wageYear && history.at(-1).wage === wage),
  );
  assert.deepEqual(
    provinceWages.map(({ wage }) => wage),
    provinceWages.map(({ wage }) => wage).toSorted((a, b) => b - a),
  );
});

test('a province has the official numbers, and the history starts with its first wage', () => {
  const { history } = wageOf({ provinceCode: '34' });

  // The ministry has no wage for Yogyakarta in 2016.
  assert.deepEqual(history[0], { year: 2017, wage: 1337645.25 });
  assert.deepEqual(
    history.find(({ year }) => year === 2026),
    { year: 2026, wage: 2417495 },
  );
  assert.equal(wageOf({ provinceCode: '94' }).history[0].year, 2024);
});

test('a wage buys more rice than beef in every province', () => {
  for (const { name, buys } of provinceWages) {
    const amountOf = (id) => buys.find((food) => food.id === id).amount;

    assert.ok(amountOf('beras-medium') > amountOf('daging-sapi'), name);
  }
});
