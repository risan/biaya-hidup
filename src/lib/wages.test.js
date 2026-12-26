import assert from 'node:assert/strict';
import test from 'node:test';
import { provinces } from './data.js';
import { cityWageOf, wageOf, provinceWages, wageYear } from './wages.js';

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

test('a city has the wage of the newest decision that counts, and the one of the next year', () => {
  const semarang = { code: '33.74', provinceCode: '33' };
  const bandung = cityWageOf({ code: '32.73', provinceCode: '32' }, 2026);

  assert.equal(cityWageOf(semarang, 2026).wage, 3701709);
  assert.deepEqual([cityWageOf(semarang, 2026).next.wage, cityWageOf(semarang, 2027).wage], [4011616, 4011616]);
  assert.equal(bandung.wage, 4737678);
  assert.equal(bandung.change, 4737678 / 4482914.09 - 1);
  // Without a newer decision, the last one stays.
  assert.equal(cityWageOf(semarang, 2030).decision.year, 2027);
});

test('a city without a wage of its own is not a province without a decision', () => {
  const kebumen = cityWageOf({ code: '33.05', provinceCode: '33' }, 2027);

  assert.deepEqual([kebumen.wage, kebumen.change, kebumen.next], [null, null, null]);
  assert.equal(cityWageOf({ code: '11.71', provinceCode: '11' }, 2026), null);
});
