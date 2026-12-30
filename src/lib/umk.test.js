import assert from 'node:assert/strict';
import test from 'node:test';
import { regencies } from './data.js';
import { createUmkLists, legalName, newestWageOf, umkListOf, umkLists, umkYear } from './umk.js';
import { cityWage, decisions, ministryRows } from './wages.js';

const placeOf = (code) => regencies.find((region) => region.code === code);
const codesOf = (province) => regencies.filter(({ provinceCode }) => provinceCode === province).map(({ code }) => code);

// Only what was known at the end of 2026, so that the numbers below stay right when new data comes in.
const asOf2026 = decisions.filter(({ year }) => year <= 2027);
const officialAsOf2026 = ministryRows.filter(({ year }) => Number(year) <= 2026);
const listsWith = (extra = [], official = []) =>
  createUmkLists([...asOf2026, ...extra], [...officialAsOf2026, ...official]);

test('every province has a list with all its places, from the highest wage to the lowest', () => {
  assert.equal(new Set(umkLists.map(({ slug }) => slug)).size, 38);

  for (const { code, main, shown, rows } of umkLists) {
    const wages = rows.map(({ amounts }) => amounts[shown.indexOf(main)]?.wage ?? 0);

    assert.deepEqual(rows.map(({ place }) => place.code).sort(), codesOf(code).sort());

    if (shown.includes(main)) {
      assert.deepEqual(
        wages,
        wages.toSorted((a, b) => b - a),
        code,
      );
    }
  }

  assert.ok(umkLists.some(({ entries }) => entries.some(({ year, own }) => year === umkYear && own.length)));
});

test('a place has its own wage, the one of its province, or none that we know', () => {
  const lists = listsWith();
  const amountsOf = (code) => umkListOf(code.slice(0, 2), lists).rows.find(({ place }) => place.code === code).amounts;

  assert.deepEqual(amountsOf('12.71')[0], { wage: 4595310, isOwn: true });
  assert.deepEqual(amountsOf('12.04')[0], { wage: 3410000, isOwn: false });
  assert.equal(amountsOf('15.07')[0], null);
});

test('the newest wage of a place skips the years that are unknown, whatever day it is', () => {
  const read = (code, lists = listsWith()) => {
    const { year, wage, isOwn } = newestWageOf(placeOf(code), lists) ?? {};

    return [year, wage, isOwn];
  };
  const unknownIn2028 = {
    province: '12',
    year: 2028,
    ump: 3600000,
    umpUrl: 'https://x.id/',
    files: [],
    without: [],
    unknown: codesOf('12'),
  };

  assert.deepEqual(read('12.71'), [2027, 4595310, true]);
  assert.deepEqual(read('31.71'), [2027, 6136941, false]);
  // Nobody says anything about Banda Aceh and Kupang in 2027.
  assert.deepEqual(read('11.71'), [2026, 4162965, true]);
  assert.deepEqual(read('53.71'), [2026, cityWage('53.71', { year: 2026 }), true]);
  assert.deepEqual(read('15.07'), [undefined, undefined, undefined]);
  assert.deepEqual(read('12.71', listsWith([unknownIn2028])), [2027, 4595310, true]);
});

test('the title of a list has the newest year that says something about the cities', () => {
  const mainOf = (province, lists = listsWith()) => {
    const { year, own, isSure } = umkListOf(province, lists).main;

    return [year, own.length > 0, isSure];
  };
  const jakarta2028 = {
    province: '31',
    year: 2028,
    ump: 6500000,
    umpUrl: 'https://x.id/',
    files: [{ url: 'https://x.id/' }],
    without: codesOf('31'),
  };

  assert.deepEqual(mainOf('12'), [2027, true, true]);
  // The only place of Nusa Tenggara Timur with an UMK is unknown in 2027.
  assert.deepEqual(mainOf('53'), [2026, true, false]);
  assert.deepEqual(mainOf('75'), [2027, false, false]);
  assert.deepEqual(mainOf('31', listsWith([jakarta2028])), [2028, false, true]);
});

test('a wage of the ministry counts before there is a decision about the cities', () => {
  const lists = listsWith([], [{ year: '2027', 92: '4000000' }]);
  const { entries, main, rows } = umkListOf('92', lists);

  assert.equal(umkListOf('92', listsWith()).entries[0].year, 2026);
  assert.deepEqual([entries[0].year, entries[0].ump.wage, main.year], [2027, 4000000, 2026]);
  assert.ok(rows.every(({ amounts }) => amounts[0] === null && amounts[1] !== null));
});

test('a place has its legal name, with the name of its town when that is another one', () => {
  assert.deepEqual(
    ['12.71', '12.04', '14.04', '31.71', '31.01'].map((code) => legalName(placeOf(code))),
    ['Kota Medan', 'Kab. Nias', 'Kab. Indragiri Hilir (Tembilahan)', 'Kota Jakarta Pusat', 'Kab. Kepulauan Seribu'],
  );
});
