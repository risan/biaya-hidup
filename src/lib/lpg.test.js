import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lpgGroups, lpgPrice, withoutLpg } from './lpg.js';

test('each province is in one group, or has no price', () => {
  const names = [...lpgGroups.flatMap((group) => group.names), ...withoutLpg];

  assert.equal(names.length, 39);
  assert.equal(new Set(names).size, 39);
  assert.ok(lpgGroups.every(({ small, large }) => small > 50_000 && large > small));
});

test('a city has the price of its province, and Batam its own', () => {
  const groupOf = (name) => lpgGroups.find(({ names }) => names.includes(name));
  const pricesOf = ({ small, large }) => ({ small, large });

  assert.deepEqual(lpgPrice({ code: '32.73', provinceCode: '32' }), pricesOf(groupOf('Jawa Barat')));
  assert.deepEqual(lpgPrice({ code: '21.71', provinceCode: '21' }), pricesOf(groupOf('Kota Batam')));
  assert.notDeepEqual(groupOf('Kota Batam'), groupOf('Kepulauan Riau'));
  assert.equal(lpgPrice({ code: '53.71', provinceCode: '53' }), null);
});
