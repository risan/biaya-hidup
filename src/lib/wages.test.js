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
  fileOf,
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
  assert.throws(() => checkDecisions([{ ...only[0], files: [{ number: '1' }] }], cityRows), /cities.csv/);
  assert.throws(
    () => checkDecisions([{ ...only[0], files: [...only[0].files, { number: '1' }] }], cityRows),
    /cities.csv/,
  );
  assert.throws(() => checkDecisions([{ ...only[0], without: [] }], cityRows), /cities.csv/);
  assert.throws(() => checkDecisions([...only, ...only], cityRows), /two decisions/);
});

test('the regulation of the ministry can come after the decisions of the governor', () => {
  const [decision] = decisions.filter(({ province, year }) => province === '73' && year === 2027);
  const { files, unknown } = decision;
  const later = { ...decision, files: [...files, { number: '1', isMinistry: true }], without: unknown, unknown: [] };

  assert.doesNotThrow(() => checkDecisions([later], cityRows));
  assert.equal(fileOf('73.01', later).number, '1');
  assert.equal(fileOf('73.71', later).number, '1991/XI/Tahun 2026');
  // Without the regulation, no file says that the other places have no wage of their own.
  assert.throws(() => checkDecisions([{ ...later, files }], cityRows), /No file says/);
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

test('the wages that were typed from scans are right', () => {
  const typed = [
    // Yogyakarta, Sleman, Bantul, Kulon Progo, Gunungkidul.
    [2026, ['34.71', 2827593], ['34.04', 2624387], ['34.02', 2509001], ['34.01', 2504520], ['34.03', 2468378]],
    [2027, ['34.71', 3015487], ['34.04', 2834658], ['34.02', 2727000], ['34.01', 2726300], ['34.03', 2726000]],
    // Lampung: Bandar Lampung, Metro, Lampung Selatan, Way Kanan, Mesuji.
    [2026, ['18.71', 3491889], ['18.72', 3050498], ['18.01', 3219609], ['18.08', 3215764], ['18.11', 3227333]],
    [2027, ['18.71', 3762790], ['18.72', 3292402], ['18.01', 3479690], ['18.08', 3466015], ['18.11', 3465007]],
    // Bengkulu: Mukomuko, Bengkulu, Bengkulu Tengah, Bengkulu Utara, Rejang Lebong.
    [
      2026,
      ['17.06', 3217086],
      ['17.71', 3089218.66],
      ['17.09', 2945142.2],
      ['17.03', 2906158.92],
      ['17.02', 2841749.59],
    ],
    // South Sumatra: Muara Enim, Lahat, Musi Rawas, Musi Banyuasin, Banyuasin.
    [2027, ['16.03', 4466085], ['16.04', 4327407], ['16.05', 4326186], ['16.06', 4327806], ['16.07', 4249677]],
    // OKU Timur, OKI, PALI, Prabumulih.
    [2027, ['16.08', 4280716], ['16.02', 4222917], ['16.12', 4221652], ['16.74', 4223485]],
    // West Kalimantan: Pontianak, Kubu Raya, Mempawah, Singkawang, Sambas, Bengkayang, Landak.
    [2026, ['61.71', 3205220], ['61.12', 3100000], ['61.02', 3220801], ['61.72', 3247387], ['61.01', 3202663]],
    [2026, ['61.07', 3252580], ['61.08', 3211256]],
    // Sanggau, Melawi, Sintang, Kapuas Hulu, Ketapang, Kayong Utara.
    [2026, ['61.03', 3121747], ['61.10', 3109431], ['61.05', 3187965], ['61.06', 3106259], ['61.04', 3561801]],
    [2026, ['61.11', 3370586]],
    // Bali: Badung, Denpasar, Gianyar, Tabanan. Then Kupang.
    [2026, ['51.03', 3791002.57], ['51.71', 3499878.78], ['51.04', 3316798.48], ['51.02', 3287678.87]],
    [2026, ['53.71', 2532852.79]],
    // Central Sulawesi: Palu, Morowali Utara, Poso, Buol. Southeast Sulawesi: Kendari, Kolaka, Konawe Utara.
    [2026, ['72.71', 3619466.72], ['72.12', 4408209], ['72.02', 3268227], ['72.05', 3198109.05]],
    [2026, ['74.71', 3516070.42], ['74.01', 3688130.26], ['74.09', 3510505.7]],
  ];

  for (const [year, ...wages] of typed) {
    assert.deepEqual(
      wages.map(([code]) => [code, cityWage(code, { year })]),
      wages,
    );
  }
});
