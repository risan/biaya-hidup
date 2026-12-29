import assert from 'node:assert/strict';
import test from 'node:test';
import { joinFiles, readDecision, withoutDecision } from './decisions.js';

const REGENCIES = [
  { code: '36.03', name: 'Kab. Tangerang', region: 'Kabupaten Tangerang' },
  { code: '36.71', name: 'Kota Tangerang', region: 'Kota Tangerang' },
  { code: '36.74', name: 'Kota Tangerang Selatan', region: 'Kota Tangerang Selatan' },
];
const DECISION = { year: 2026, number: '703 Tahun 2025', ump: 3_100_881.4, without: [] };
const headOf = (number, year) =>
  `NOMOR : ${number}\nTENTANG\nUPAH MINIMUM KABUPATEN/KOTA TAHUN ${year}\nGUBERNUR BANTEN,\nMenimbang : a. bahwa\n`;
const head = headOf('703 TAHUN\n2025', '202 6');
const table = `NO KABUPATEN/KOTA UMK 2026 UMK 2025
1. Kabupaten Tangerang Rp.5.210.377.00 Rp4.901.117,00 6,31%
2 DAERAH KOTA
TANGERANG 5.399.405,69
3. Kota Tangerang
Selatan 5.247.870
`;
const read = (text, changes = {}) => readDecision(text, { ...DECISION, ...changes }, REGENCIES);
const join = (files, without = [], unknown = []) =>
  joinFiles(
    files.map(([number, wages, isMinistry]) => ({ number, isMinistry, wages: new Map(wages) })),
    { without, unknown },
    REGENCIES,
  );

test('a table is read by name, with the first amount of a row, also when a name has two lines', () => {
  assert.deepEqual(
    [...read(head + table)],
    [
      ['36.03', 5210377],
      ['36.71', 5399405.69],
      ['36.74', 5247870],
    ],
  );
});

test('the wages of single industries after the table do not count', () => {
  assert.equal(read(`${head}${table}LAMPIRAN II\n1. Kota Tangerang 6.000.000`).get('36.71'), 5399405.69);
});

test('another decision, or one about another year, is refused, also when the text names the one that we want', () => {
  const newer = `${headOf('810 Tahun 2026', 2027)}mencabut Keputusan Nomor 703 Tahun 2025 tentang Upah Minimum Tahun 2026\n`;

  assert.throws(() => read(table), /not decision/);
  assert.throws(() => read(newer + table), /not decision/);
  assert.throws(() => read(head + table, { year: 2027 }), /not decision/);
  // The number has this year.
  assert.throws(() => read(head + table, { year: 2025 }), /not decision/);
});

test('a table that starts with the wages of last year is refused', () => {
  assert.throws(() => read(head + table.replace('UMK 2026 UMK 2025', 'UMK 2025 UMK 2026')), /wages of 2025/);
});

test('a decision about one place has its wage in a sentence', () => {
  const one = `${headOf('1991/XI/Tahun 202611/III/Tahun 2023', 2026)}KESATU : Upah Minimum Kota Tangerang Tahun 2026 sebesar
Rp5.399.405,69 (lima juta) KEDUA : Upah Minimum Sektoral Kota Tangerang Tahun 2026 sebesar Rp6.000.000`;
  const number = '1991/XI/Tahun 2026';

  assert.deepEqual([...read(one, { number })], [['36.71', 5399405.69]]);
  assert.equal(read(one.replace('Rp5.399.405,69', 'Rp.5.399.405.69'), { number }).get('36.71'), 5399405.69);

  for (const amount of ['Rp5.399.405,6', 'Rp5.399.4056', 'Rp5399405']) {
    assert.throws(() => read(one.replace('Rp5.399.405,69', amount), { number }), /No wage found/, amount);
  }

  assert.throws(() => read(one, { number: '1991/XI' }), /not decision/);
  assert.throws(() => read(one.replace('Tangerang Tahun', 'Bekasi Tahun'), { number }), /Unexpected place/);
  assert.throws(() => read(one.replace('Tangerang Tahun 2026', 'Tangerang Tahun 2025'), { number }), /or year/);
});

test('a place is in a file, or we know that it has no wage of its own, or that no file names it', () => {
  const first = ['1', [['36.03', 5_210_377]]];
  const second = ['2', [['36.71', 5_399_405]]];

  assert.throws(() => join([first, second]), /: Kota Tangerang Selatan$/);
  assert.equal(join([first, second], ['36.74']).get('36.71').number, '2');
  assert.equal(join([first, second], [], ['36.74']).size, 2);
  assert.throws(() => join([first, second], ['36.71', '36.74']), /: Kota Tangerang$/);
});

test('two files with the same place must have the same wage, and the decision of the governor counts', () => {
  const joined = (wage) =>
    join(
      [
        ['2', [['36.03', wage]], true],
        ['1', [['36.03', 5_210_377]]],
      ],
      ['36.71', '36.74'],
    );

  assert.deepEqual([...joined(5_210_377)], [['36.03', { wage: 5_210_377, number: '1' }]]);
  assert.throws(() => joined(5_210_378), /another wage for 36.03/);
});

test('a wage can be the same as the one of the province, but not lower, and we must know that one', () => {
  assert.equal(read(head + table, { ump: 5_210_377 }).get('36.03'), 5210377);
  assert.throws(() => read(head + table, { ump: 5_210_378 }), /Unexpected wage 5210377 for 36.03/);
  assert.throws(() => read(head + table, { ump: undefined }), /Unexpected wage/);
  assert.throws(() => read(head + table.replace('5.247.870', '52.247.870')), /Unexpected wage 52247870/);
});

test('a province needs a decision about its cities when it had one before, and else a wage of its own', () => {
  const files = [{ number: '1' }];
  const entry = (province, year, changes) => ({ province, year, files, without: [`${province}.01`], ...changes });
  const onlyProvince = (province) => ({ files: [], without: [], unknown: [`${province}.01`] });
  const decisions = [
    entry('32', 2025),
    entry('32', 2026),
    entry('33', 2026),
    entry('33', 2027),
    entry('34', 2026),
    entry('34', 2027, onlyProvince('34')),
    entry('35', 2027, onlyProvince('35')),
    // Nobody read the file of this year.
    entry('36', 2026),
    entry('36', 2027, { without: [], unknown: ['36.01'] }),
  ];
  const codes = ['31', '32', '33', '34', '35', '36'];
  const rowOf = (year) => ({ year, ...Object.fromEntries(codes.map((code) => [code, '3000000'])) });
  const data = {
    ministry: [rowOf('2026'), rowOf('2028')],
    cityRows: [],
    provinces: codes.map((code) => ({ code })),
    regencies: codes.map((code) => ({ code: `${code}.01` })),
  };
  const missing = (year) => withoutDecision(decisions, data, year).map(({ code }) => code);

  assert.deepEqual(missing(2026), []);
  assert.deepEqual(missing(2027), ['31', '32', '34', '36']);
  assert.deepEqual(missing(2028), ['32', '33', '34', '36']);
});

test('a city that had a wage last year is not forgotten when the others of its province are known', () => {
  const files = [{ number: '1' }];
  const decisions = [
    { province: '53', year: 2026, files, without: ['53.01'] },
    { province: '53', year: 2027, files, without: ['53.01'], unknown: ['53.71'] },
  ];
  const data = {
    ministry: [],
    cityRows: [{ year: '2026', code: '53.71', wage: '2532852.79', decision: '1' }],
    provinces: [{ code: '53' }],
    regencies: [{ code: '53.01' }, { code: '53.71' }],
  };

  assert.equal(withoutDecision(decisions, data, 2027).length, 1);

  const [earlier, now] = decisions;

  // It had no wage last year either, so the province already has all that it had.
  assert.equal(
    withoutDecision([{ ...earlier, without: ['53.01', '53.71'] }, now], { ...data, cityRows: [] }, 2027).length,
    0,
  );
  // A source says that it has none now.
  assert.equal(withoutDecision([earlier, { ...now, without: ['53.01', '53.71'], unknown: [] }], data, 2027).length, 0);
});

test('the regulation of the ministry is read from the part about the province', () => {
  const annex = `NOMOR 18 TAHUN 2026 TENTANG PEDOMAN BANTUAN SUBSIDI GAJI/UPAH Menimbang : a. bahwa
KABUPATEN/KOTA UPAH MINIMUM KABUPATEN/KOTA 2026 (Dalam Rupiah)
7 Kepulauan Riau 1 Kabupaten Lingga Tidak ditetapkan UMK, sehingga menggunakan UMP Kepulauan Riau sebesar Rp3.879.520,00
2 Kota Tanjungpinang 9 Banten 1 Kabupaten Tangerang Rp5.210.377,00 Rp5.300.000,00 2 Kota Cilegon Tidak ditetapkan UMK,
sehingga menggunakan UMP Banten sebagai acuan sebesar jdih.kemnaker.go.id - 9 - KABUPATEN/KOTA 1 2 3 4 5
3 Kota Tangerang Rp5.300.000,00 4 Kota Tangerang Selatan Rp5.247.870,00 Rp5.300.000,00 5 Kota Serangjdih.kemnaker.go.id`;
  const decision = { ...DECISION, number: '18 Tahun 2026', isMinistry: true, without: ['36.71'] };

  assert.deepEqual(
    [...readDecision(annex, decision, REGENCIES)],
    [
      ['36.03', 5210377],
      ['36.74', 5247870],
    ],
  );
  // A place that is not in the annex is unknown. That is not the same as a place without a wage.
  const serang = { code: '36.73', name: 'Kota Serang', region: 'Kota Serang' };
  const lebak = { code: '36.02', name: 'Kab. Lebak', region: 'Kabupaten Lebak' };
  const readAll = (changes) => readDecision(annex, { ...decision, ...changes }, [...REGENCIES, serang, lebak]).size;

  assert.equal(readAll({ without: ['36.71', '36.73'], unknown: ['36.02'] }), 2);
  assert.throws(() => readAll({ without: ['36.71', '36.73', '36.02'] }), /: 36.02$/);
  assert.throws(() => readAll({ without: ['36.71'], unknown: ['36.73', '36.02'] }), /: 36.73$/);
  assert.throws(() => readDecision(annex, { ...decision, year: 2027 }, REGENCIES), /not of 2027/);
  assert.throws(() => readDecision(annex.replace('KOTA 2026', 'KOTA'), decision, REGENCIES), /not of 2026/);
  assert.throws(() => readDecision(annex, { ...decision, isMinistry: false }, REGENCIES), /not decision/);
});
