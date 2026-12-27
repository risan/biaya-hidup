import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupPrices, lpgGroups, lpgRegionOf, withoutLpg } from './lpg.js';

test('each region is in one group, or has no price', () => {
  assert.equal(new Set([...lpgGroups.flatMap(({ names }) => names), ...withoutLpg]).size, 39);
  assert.ok(lpgGroups.every(({ small, large }) => small > 50_000 && large > small));
});

test('regions with the same prices are together, from the lowest price', () => {
  const region = (name, small, large) => ({ name, small, large });

  assert.deepEqual(
    groupPrices([
      region('Aceh', 111, 232),
      region('Batam', 100, 209),
      region('Riau', 111, 232),
      region('Bali', 111, 230),
    ]).map(({ small, large, names }) => [small, large, names.join()]),
    [
      [100, 209, 'Batam'],
      [111, 230, 'Bali'],
      [111, 232, 'Aceh,Riau'],
    ],
  );
});

test('a city has the price of its province, with the name of the place that it is for', () => {
  assert.equal(lpgRegionOf({ code: '32.73', provinceCode: '32' }).name, 'Jawa Barat');
  assert.equal(lpgRegionOf({ code: '21.71', provinceCode: '21' }).name, 'Kota Batam');
  assert.equal(lpgRegionOf({ code: '81.72', provinceCode: '81' }).name, 'Maluku (Ambon)');
});
