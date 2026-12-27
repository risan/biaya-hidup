import assert from 'node:assert/strict';
import test from 'node:test';
import { places } from './ministry.js';
import { RENT_KINDS, rentMiddle, rentOf, rentPlaces, rentYear } from './rent.js';

const placeOf = (code) => places.find((place) => place.code === code);

test('150 places have a rent of each kind, and the middle is in the middle', () => {
  assert.equal(rentPlaces.length, 150);
  assert.ok(rentYear >= 2025);

  for (const kind of RENT_KINDS) {
    assert.ok(rentPlaces.every(({ rent }) => rent[kind] >= 50_000 && rent[kind] <= 20_000_000));
    // Places can have the same rent.
    assert.ok(rentPlaces.filter(({ rent }) => rent[kind] > rentMiddle[kind] + 1).length <= 75);
    assert.ok(rentPlaces.filter(({ rent }) => rent[kind] < rentMiddle[kind] - 1).length <= 75);
  }
});

test('the cities of Jakarta share one rent, and a place outside the survey has none', () => {
  assert.deepEqual(rentOf(placeOf('31.71')), rentOf(placeOf('31.74')));
  assert.ok(rentOf(placeOf('31.71')).kontrak);
  assert.equal(rentOf(placeOf('32.01')), null);
});
