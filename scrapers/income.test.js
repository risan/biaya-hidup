import assert from 'node:assert/strict';
import test from 'node:test';
import { CHECKS, duePeriod, lateFiles, mergeNew, readSpending, readTable } from './income.js';

const names = new Map([
  ['3400', { code: '34', names: ['D I YOGYAKARTA', 'DI YOGYAKARTA'] }],
  ['9999', { code: '00', names: ['RATA-RATA'] }],
]);
const table = {
  id: 583,
  title: 'Upah',
  column: 'Jumlah',
  periods: { Februari: '-02', Agustus: '-08' },
  range: { min: 50_000, max: 50_000_000 },
  year: 2025,
};
const answer = (changes = {}) => ({
  var: [{ val: 583, label: 'Upah' }],
  turvar: [
    { val: 744, label: 'Tenaga Produksi' },
    { val: 752, label: 'Jumlah' },
  ],
  tahun: [{ val: 125, label: '2025' }],
  turtahun: [
    { val: 189, label: 'Februari ' },
    { val: 190, label: 'Agustus' },
    { val: 191, label: 'Tahunan' },
  ],
  vervar: [
    { val: 3400, label: '<b>DI YOGYAKARTA</b>' },
    { val: 9999, label: 'RATA-RATA' },
  ],
  // Yogyakarta in February, its production workers, the country in both months, and the whole year.
  datacontent: {
    3400583752125189: 2914645,
    3400583744125189: 1,
    '9999583752125189': 3094818,
    9999583752125190: 3331012,
    '9999583752125191': 1,
  },
  ...changes,
});

test('a table becomes numbers by period and region code', () => {
  assert.deepEqual(
    [...readTable(answer(), names, table)],
    [
      ['2025-02', { 34: 2914645, '00': 3094818 }],
      ['2025-08', { '00': 3331012 }],
    ],
  );
});

test('a table about the whole country has rows that are not used', () => {
  const rows = new Map([
    ['3400', { names: ['Kota'] }],
    ['9999', { code: '00', names: ['Kota+Desa'] }],
  ]);
  const vervar = [
    { val: 3400, label: 'Kota' },
    { val: 9999, label: 'Kota+Desa' },
  ];

  assert.deepEqual(readTable(answer({ vervar }), rows, table).get('2025-02'), { '00': 3094818 });
});

test('a known mistake of BPS is corrected, until BPS corrects it', () => {
  const jakarta = new Map([['3100', { code: '31', names: ['DKI JAKARTA'] }]]);
  const read = (wage) =>
    readTable(
      answer({ vervar: [{ val: 3100, label: 'DKI JAKARTA' }], datacontent: { 3100583752125190: wage } }),
      jakarta,
      table,
    ).get('2025-08');

  assert.deepEqual(read(4878943), { 31: 5903603 });
  assert.deepEqual(read(5900000), { 31: 5900000 });
});

test('another table, year or place, and an impossible number stop the update', () => {
  const read = (changes) => () => readTable(answer(changes), names, table);

  assert.throws(read({ var: [{ val: 583, label: 'Upah per Jam' }] }), /is not "Upah" with .* but "Upah per Jam"/);
  assert.throws(read({ tahun: [{ val: 125, label: '2024' }] }), /has 2024, not 2025/);
  assert.throws(read({ turvar: [{ val: 752, label: 'Total' }] }), /is not/);
  assert.throws(read({ vervar: [{ val: 3400, label: 'BALI' }] }), /is "BALI", not "D I YOGYAKARTA" or/);
  assert.throws(read({ vervar: [{ val: 7, label: 'BALI' }] }), /is "BALI"/);
  assert.throws(read({ datacontent: { '9999583752125189': 3094 } }), /Unexpected number 3094/);
});

// Table 2824 as BPS answers it: one period for a year, three columns, and labels with spaces at the end.
const yearly = {
  id: 2824,
  title: 'Tingkat Pengangguran Terbuka menurut Jenis Kelamin dan Kabupaten/Kota',
  column: 'Jumlah',
  periods: { Tahun: '' },
  range: { min: 0, max: 40 },
  year: 2025,
};
const sleman = new Map([['3404', { code: '34.04', names: ['Sleman'] }]]);
const columns = [
  { val: 583, label: 'Laki-Laki' },
  { val: 584, label: 'Perempuan' },
  { val: 585, label: 'Jumlah ' },
];
const annual = (changes = {}) => ({
  var: [{ val: 2824, label: `${yearly.title} ` }],
  turvar: columns,
  tahun: [{ val: 125, label: '2025' }],
  turtahun: [{ val: 0, label: 'Tahun' }],
  vervar: [{ val: 3404, label: 'Sleman' }],
  datacontent: { 340428245851250: 4.07 },
  ...changes,
});

test('only a number is a number: not a text, a yes or no, or a list', () => {
  const read = (value) => readTable(annual({ datacontent: { 340428245851250: value } }), sleman, yearly);

  for (const value of ['', ' ', '4.07', false, true, [4], Number.NaN]) {
    assert.throws(() => read(value), /Unexpected number/, JSON.stringify(value));
  }

  assert.deepEqual(read(0).get('2025'), { 34.04: 0 });
  assert.equal(read(null).size, 0);
  assert.equal(read().size, 0);
});

test('a table without the expected column, period or year stops the update', () => {
  const read = (changes) => () => readTable(annual(changes), sleman, yearly);

  for (const changes of [
    { turtahun: [{ val: 0, label: 'Agustus' }] },
    { turtahun: [] },
    { turtahun: [...annual().turtahun, ...annual().turtahun] },
    { turvar: columns.slice(0, 2) },
    { turvar: [...columns, columns[2]] },
    { vervar: [] },
  ]) {
    assert.throws(read(changes), /is not .* with the column "Jumlah" and the periods Tahun/, JSON.stringify(changes));
  }

  assert.throws(read({ tahun: undefined }), /has undefined, not 2025/);
  assert.throws(read({ tahun: [{ val: 124, label: '2024' }] }), /has 2024, not 2025/);
  assert.throws(read({ tahun: [] }), /has undefined, not 2025/);
  // A year without numbers, which still must be the same table.
  assert.equal(read({ tahun: [], datacontent: [] })().size, 0);
  assert.throws(read({ tahun: [], datacontent: [], turtahun: [] }), /is not/);
  // One of two periods is not enough.
  assert.throws(
    () => readTable(answer({ turtahun: [{ val: 189, label: 'Februari' }] }), names, table),
    /periods Februari, Agustus/,
  );
});

const cell = (text) => `<td class="x">${text}</td>`;
const row = (...cells) => `<tr>${cells.map(cell).join('')}</tr>`;
const spendingTable = (rows, years = ['2025', '2026']) => ({
  title:
    'Rata\u2011Rata Pengeluaran per Kapita Sebulan Untuk Makanan dan Bukan Makanan di Daerah Perkotaan dan Perdesaan Menurut Provinsi (rupiah), 2025-2026',
  table: [
    row('Provinsi', 'Makanan', 'Bukan makanan', 'Jumlah'),
    row(...years, ...years, ...years),
    ...rows,
    row('Sumber : Publikasi Statistik Indonesia'),
  ].join(''),
});
const codes = new Map([
  ['Papua Selatan', '93'],
  ['Kalimantan Utara', '65'],
]);
const papua = row('Papua Selatan', '-', '837.779', '-', '713.132', '-', '1.550.911');
const borneo = row('Kalimantan Utara 1)', '838.916', '918.109', '887.535', '893.043', '1.726.451', '1.811.153');

test('the spending has food and the total of each year, also as escaped HTML', () => {
  const page = spendingTable([papua, borneo]);
  const escaped = { ...page, table: page.table.replaceAll('<', '&lt;').replaceAll('>', '&gt;') };

  for (const { food, total } of [readSpending(page, codes), readSpending(escaped, codes)]) {
    assert.deepEqual(Object.fromEntries(food), { 2025: { 65: 838916 }, 2026: { 65: 918109, 93: 837779 } });
    // BPS rounds each number on its own.
    assert.deepEqual(Object.fromEntries(total), { 2025: { 65: 1726451 }, 2026: { 65: 1811153, 93: 1550911 } });
  }
});

test('spending in another form stops the update', () => {
  const read = (page) => () => readSpending(page, codes);

  assert.throws(read({ ...spendingTable([papua, borneo]), title: 'Pengeluaran' }), /is "Pengeluaran"/);
  assert.throws(read(spendingTable([papua, borneo], ['2025', '2027'])), /other columns/);
  assert.throws(read(spendingTable([papua])), /does not have 65/);
  assert.throws(
    read(spendingTable([papua, borneo, row('Papua Utara', '1.000', '1.000', '1.000')])),
    /unknown province "Papua Utara"/,
  );
  assert.throws(read(spendingTable([papua, borneo.replace('918.109', '981.109')])), /does not add up/);
  assert.throws(read(spendingTable([papua, borneo.replace('918.109', '')])), /does not add up/);
});

const saved = new Map([
  ['2025-02', { '00': 3_000_000, 31: 4_800_000 }],
  ['2025-08', { '00': 3_100_000, 31: 4_800_000 }],
]);
const merge = (found, isWrong) => mergeNew(saved, new Map(Object.entries(found)), isWrong);

test('a new period waits until every place has it, and the other ones stay', () => {
  const full = { '00': 3_200_000, 31: 4_900_000 };
  const later = { '00': 3_300_000, 31: 5_000_000 };

  assert.deepEqual([...merge({ '2026-02': full, '2026-08': later }).keys()].slice(2), ['2026-02', '2026-08']);
  assert.deepEqual([...merge({ '2026-02': full, '2026-08': { 31: 5_000_000 } }).keys()].slice(2), ['2026-02']);
  assert.deepEqual([...merge({ '2026-02': { '00': 3_200_000 }, '2026-08': later }).keys()].slice(2), ['2026-08']);
  // BPS fills a period between two saved ones.
  assert.deepEqual(merge({ '2025-05': { '00': 3_050_000 } }), saved);
  assert.deepEqual(merge({}), saved);
});

test('a new number that repeats or jumps stops the update, in every period', () => {
  const full = { '00': 3_200_000, 31: 4_900_000 };

  assert.throws(() => merge({ '2026-02': { ...full, 31: 4_800_000 } }), /31 has 4800000 in 2026-02, after 4800000/);
  // Also when a later period is there, complete or not.
  assert.throws(() => merge({ '2026-02': { ...full, 31: 4_800_000 }, '2026-08': { '00': 3_300_000 } }), /in 2026-02/);
  assert.throws(() => merge({ '2026-02': full, '2026-08': { '00': 32_000_000, 31: 5_000_000 } }), /00 has 32000000/);
  // A correction of an old number.
  assert.deepEqual(merge({ '2025-08': { 31: 5_900_000 } }).get('2025-08'), { '00': 3_100_000, 31: 5_900_000 });
  assert.throws(() => merge({ '2025-08': { 31: 480_000 } }), /31 has 480000 in 2025-08/);
  assert.throws(() => merge({ '2025-02': { '00': 3_100_000 } }), /00 has 3100000 in 2025-08, after 3100000/);
});

test('a row that was added by hand must have every place before the update goes on', () => {
  const full = { '00': 3_200_000, 31: 4_900_000 };
  const seeded = new Map([...saved, ['2026-02', { 31: 4_900_000 }]]);
  const update = (found) => mergeNew(seeded, new Map(Object.entries(found)));

  assert.throws(() => update({}), /2026-02 does not have 00/);
  // Also when a later period is there, as incomplete as this one.
  assert.throws(() => update({ '2026-08': { 31: 5_000_000 } }), /2026-02 does not have 00/);
  assert.deepEqual(update({ '2026-02': full }).get('2026-02'), full);
  // An old row can lack a place: BPS left some numbers of old years out.
  const gap = new Map([...saved, ['2026-02', { 31: 4_900_000 }], ['2026-08', { '00': 3_300_000, 31: 5_000_000 }]]);

  assert.equal(mergeNew(gap, new Map()).size, 4);
});

test('a share of poor people can stay the same, but not double', () => {
  assert.equal(merge({ '2026-02': { '00': 3_100_000, 31: 4_800_000 } }, CHECKS['poor-share']).size, 3);
  assert.throws(() => merge({ '2026-02': { '00': 31_000_000, 31: 4_800_000 } }, CHECKS['poor-share']), /00 has/);
});

test('a share of unemployed people can be 20 times as much, but not 10 points more', () => {
  const read = (value) =>
    mergeNew(new Map([['2024', { 95: 0 }]]), new Map([['2025', { 95: value }]]), CHECKS.unemployment);

  assert.deepEqual(read(0).get('2025'), { 95: 0 });
  assert.deepEqual(read(9.5).get('2025'), { 95: 9.5 });
  assert.throws(() => read(10.5), /95 has 10.5 in 2025, after 0/);
});

test('the index of human development moves slowly', () => {
  const read = (value) => mergeNew(new Map([['2025', { 31: 80 }]]), new Map([['2026', { 31: value }]]), CHECKS.hdi);

  // A rise of a quarter and a fall of a fifth.
  assert.deepEqual(read(100).get('2026'), { 31: 100 });
  assert.deepEqual(read(64).get('2026'), { 31: 64 });
  assert.throws(() => read(63.9), /31 has 63.9/);
  assert.throws(() => read(18.5), /31 has 18.5 in 2026/);
  assert.throws(() => read(60), /31 has 60/);
});

test('the two numbers of BPS for a place that moved to a new province must be the same', () => {
  const places = new Map([
    ['9106', { code: '96.02', names: ['Sorong'] }],
    ['9203', { code: '96.02', names: ['Sorong'] }],
  ]);
  const vervar = [
    { val: 9106, label: 'Sorong' },
    { val: 9203, label: 'Sorong' },
  ];
  const read = (old, now) =>
    readTable(answer({ vervar, datacontent: { '9106583752125189': old, '9203583752125189': now } }), places, table);

  assert.deepEqual(read(3000000, 3000000).get('2025-02'), { 96.02: 3000000 });
  assert.deepEqual(read(3000000).get('2025-02'), { 96.02: 3000000 });
  assert.throws(() => read(3000000, 3100000), /Sorong has 3000000 and 3100000 in 2025-02/);
});

test('the update fails when BPS is much later than before', () => {
  assert.equal(duePeriod('wages', '2027-03-24'), '2026-02');
  assert.equal(duePeriod('wages', '2027-04-24'), '2026-08');
  assert.equal(duePeriod('wages', '2027-10-24'), '2027-02');
  assert.equal(duePeriod('spending', '2027-03-24'), '2025');
  assert.equal(duePeriod('spending', '2027-04-24'), '2026');

  // A file with the old numbers only, because BPS had no answer.
  assert.deepEqual(
    lateFiles(
      [
        { file: 'poverty-line', rows: new Map([['2026', {}]]) },
        { file: 'spending', rows: new Map([['2027', {}]]) },
        { file: 'poor-share', rows: new Map() },
      ],
      '2028-04-24',
    ),
    ['poverty-line', 'poor-share'],
  );
});
