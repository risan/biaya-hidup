import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bank, cities, regencies } from './data.js';
import { differenceFromBank, ministry, places } from './ministry.js';

const JAKARTA = '31.71';

test('the last price is the same since the day after the last other price', () => {
  const start = ministry.dates.slice(0, 5);
  const since = (...prices) => start.indexOf(ministry.sameSince(prices));

  assert.equal(since(100, 120, 120, null, 120), 1);
  assert.equal(since(100, 120, null, 100, null), 3);
  assert.equal(since(null, 100, 100, 100, 100), 1);
  assert.equal(since(100, null, 120, 120, 120), 2);
  assert.equal(ministry.sameSince([null, null]), null);
});

test('only a similar food with the same unit is compared with Bank Indonesia', () => {
  const byId = (id) => ministry.foods.find((food) => food.id === id);
  const compared = ministry.foods.filter(({ bankFood }) => bankFood);

  assert.equal(differenceFromBank(byId('beras-medium'), JAKARTA), null);
  assert.equal(differenceFromBank(byId('minyakita'), JAKARTA), null);
  assert.ok(Math.abs(differenceFromBank(byId('telur-ayam'), JAKARTA)) < 0.3);
  assert.ok(compared.length > 5);

  for (const { bankFood, unit } of compared) {
    assert.equal(unit, 'kg');
    assert.ok(
      bank.foods.some(({ id }) => id === bankFood),
      bankFood,
    );
  }
});

test('every place has its own address, and every regency has borders', () => {
  const { geometries } = JSON.parse(readFileSync('data/borders/regencies.json', 'utf8')).objects.regencies;

  assert.equal(new Set(regencies.map(({ slug }) => slug)).size, 514);
  assert.ok(cities.every((city) => places.includes(city)));
  assert.deepEqual(
    geometries.map(({ properties }) => properties.code).sort(),
    regencies.map(({ code }) => code).sort(),
  );
});
