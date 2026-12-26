import assert from 'node:assert/strict';
import test from 'node:test';
import { provinces } from './data.js';
import {
  checkDecisions,
  cityRows,
  cityWage,
  cityWageChange,
  decisions,
  decisionsOf,
  provinceWageIn,
  wageOf,
  provinceWages,
  wageYear,
} from './wages.js';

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

test('a decision counts from its own year, and the one of the next year is known before', () => {
  const yearsOf = (province, year) => {
    const { current, next } = decisionsOf(province, year);

    return [current?.year, next?.year];
  };

  assert.deepEqual(yearsOf('33', 2026), [2026, 2027]);
  assert.deepEqual(yearsOf('33', 2027).at(0), 2027);
  // A province whose first decision is about the next year.
  assert.deepEqual(yearsOf('33', 2025), [undefined, 2026]);
  // Jakarta never has one.
  assert.deepEqual(yearsOf('31', 2026), [undefined, undefined]);
});

test('a city has its own wage and the change of it, or none', () => {
  assert.equal(cityWage('33.74', { year: 2026 }), 3701709);
  assert.equal(cityWage('33.05', { year: 2027 }), null);
  assert.equal(cityWageChange('32.73', { year: 2026 }), 4737678 / 4482914.09 - 1);
  assert.equal(cityWageChange('33.05', { year: 2027 }), null);
});

test('a decision that was not read, lost a place, or changed its number stops the build', () => {
  const only = decisions.filter(({ province, year }) => province === '33' && year === 2027);

  assert.doesNotThrow(() => checkDecisions(only, cityRows));
  assert.throws(() => checkDecisions([{ ...only[0], year: 2030 }], cityRows), /cities.csv/);
  assert.throws(() => checkDecisions([{ ...only[0], number: '1' }], cityRows), /cities.csv/);
  assert.throws(() => checkDecisions([{ ...only[0], without: [] }], cityRows), /cities.csv/);
  assert.throws(() => checkDecisions([...only, ...only], cityRows), /two decisions/);
});

test('no city wage is lower than the one of the province, and each rises a little every year', () => {
  for (const { province, year, ump, umpUrl } of decisions) {
    const official = wageOf({ provinceCode: province }).history.find((item) => item.year === year);

    assert.ok(official ? official.wage === ump : umpUrl, `${province} ${year}`);

    for (const { code, wage } of cityRows.filter(
      (row) => row.code.startsWith(`${province}.`) && Number(row.year) === year,
    )) {
      const before = cityWage(code, { year: year - 1 });
      // This also finds typing mistakes. The largest rise so far is 32%, in Pangandaran in 2027.
      const [lowest, highest] = before ? [before, before * 1.35] : [0, ump * 3];

      assert.ok(wage >= ump && wage > lowest && wage < highest, `${code} ${year}`);
    }
  }
});

test('the wage of the province changes on 1 January, also when the ministry does not have the new one yet', () => {
  assert.deepEqual(provinceWageIn('33', 2026), { year: 2026, wage: 2327386.07, change: 2327386.07 / 2169349 - 1 });
  assert.deepEqual(provinceWageIn('33', 2027), { year: 2027, wage: 2655454, change: 2655454 / 2327386.07 - 1 });
  // A province without decisions.
  assert.equal(provinceWageIn('31', 2026).year, 2026);
});

test('the wages that were typed from the scans of Yogyakarta are right', () => {
  const wagesOf = (year) => ['34.71', '34.04', '34.02', '34.01', '34.03'].map((code) => cityWage(code, { year }));

  // Yogyakarta, Sleman, Bantul, Kulon Progo, Gunungkidul.
  assert.deepEqual(wagesOf(2026), [2827593, 2624387, 2509001, 2504520, 2468378]);
  assert.deepEqual(wagesOf(2027), [3015487, 2834658, 2727000, 2726300, 2726000]);
});
