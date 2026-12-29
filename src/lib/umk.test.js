import assert from 'node:assert/strict';
import test from 'node:test';
import { regencies } from './data.js';
import { newestWageOf, umkListOf, umkLists } from './umk.js';
import { cityWage, umpOf } from './wages.js';

test('every province has a list with all its places, from the highest wage to the lowest', () => {
  assert.equal(umkLists.length, 38);
  assert.equal(new Set(umkLists.map(({ slug }) => slug)).size, 38);

  for (const { code, year, decisions, rows, own } of umkLists) {
    const index = decisions.findIndex((decision) => decision.year === year);
    const wages = rows.map(({ amounts }) => amounts[index]?.wage ?? 0);

    assert.equal(rows.length, regencies.filter(({ provinceCode }) => provinceCode === code).length);
    assert.deepEqual(
      wages,
      wages.toSorted((a, b) => b - a),
      code,
    );
    assert.ok(own.every(({ place, wage }) => cityWage(place.code, { year }) === wage));
  }
});

test('a place without an UMK has the wage of its province, and one that we do not know has no amount', () => {
  const amountIn = (code, year) => {
    const { decisions, rows } = umkListOf(code.slice(0, 2));

    return rows.find(({ place }) => place.code === code).amounts[
      decisions.findIndex((decision) => decision.year === year)
    ];
  };

  assert.deepEqual(amountIn('12.71', 2027), { wage: 4595310, isOwn: true });
  assert.deepEqual(amountIn('12.04', 2027), { wage: umpOf('12', 2027).wage, isOwn: false });
  assert.equal(amountIn('15.07', 2027), null);
});

test('the newest wage of a place is of a year that we know', () => {
  for (const region of regencies) {
    const { decisions, rows } = umkListOf(region.provinceCode);
    const { amounts } = rows.find(({ place }) => place.code === region.code);
    const newest = newestWageOf(region);

    if (newest) {
      const index = decisions.findIndex(({ year }) => year === newest.year);

      assert.deepEqual({ wage: newest.wage, isOwn: newest.isOwn }, amounts[index]);
      assert.ok(amounts.slice(0, index).every((amount) => amount === null));
    }
  }

  assert.ok(newestWageOf(regencies.find(({ code }) => code === '12.71')).year >= 2027);
});
