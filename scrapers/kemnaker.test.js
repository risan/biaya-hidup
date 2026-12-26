import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { mergeFiles, readSheet, readWages } from './kemnaker.js';

const codes = new Map([
  ['Aceh', '11'],
  ['DI. Yogyakarta', '34'],
]);
const fileOf = (sheet, shared = '') =>
  zipSync({ 'xl/worksheets/sheet1.xml': strToU8(sheet), 'xl/sharedStrings.xml': strToU8(shared) });

test('a sheet keeps the column of each cell, also after an empty one', () => {
  const bytes = fileOf(
    '<sheetData><row r="1"><c r="A1" s="3"/><c r="B1" t="s"><v>1</v></c><c r="C1"><v>3932552.5</v></c></row></sheetData>',
    '<sst><si><t>No</t></si><si><r><t xml:space="preserve">Upah </t></r><r><t>&amp; Gaji</t></r></si></sst>',
  );

  assert.deepEqual(readSheet(bytes), [{ B: 'Upah & Gaji', C: 3932552.5 }]);
});

test('a file about one year has the year in its title', () => {
  const rows = [
    { A: 'Upah Minimum Provinsi di Indonesia' },
    { A: 'Tahun 2026' },
    { A: 'No', B: 'Provinsi', C: 'Upah Minimum (Rp)' },
    { A: 1, B: 'Aceh', C: 3932552 },
    { A: 14, B: 'DI. Yogyakarta', C: 2417495 },
    { A: 'Rata-Rata', C: 3175023.5 },
  ];

  assert.deepEqual([...readWages(rows, codes)], [['2026', { 11: 3932552, 34: 2417495 }]]);
});

test('a file about more years has a column for each, and a province can have no wage', () => {
  const rows = [
    { A: 'Tahun 2016 – 2017' },
    { A: 'Provinsi', B: 'Tahun 2016', C: '2017*' },
    { B: '(Rp)', C: '(Rp)' },
    { A: 'Aceh', B: 2118500, C: 2500000 },
    { A: 'DI. Yogyakarta', B: '-', C: 1337645.25 },
    { A: 'Rata-rata', B: 2118500, C: 1918822.63 },
  ];

  assert.deepEqual(
    [...readWages(rows, codes)],
    [
      ['2016', { 11: 2118500 }],
      ['2017', { 11: 2500000, 34: 1337645.25 }],
    ],
  );
});

test('a province with an unknown name stops the collector, because the average differs', () => {
  const rows = [
    { A: 'Tahun 2026' },
    { A: 'Provinsi', B: 'UMP' },
    { A: 'Aceh', B: 3932552 },
    { A: 'Yogyakarta', B: 2417495 },
    { A: 'Rata-rata', B: 3175023.5 },
  ];

  assert.throws(() => readWages(rows, codes), /average of 2026/);
});

test('a year in the name of a column is the year of its wages', () => {
  const rows = [
    { A: 'Tahun 2026' },
    { A: 'Provinsi', B: 'UMP 2025', C: 'Upah Minimum 2026** (Rp)' },
    { A: 'Aceh', B: 3685616, C: 3932552 },
    { A: 'Rata-rata', B: 3685616, C: 3932552 },
  ];

  assert.deepEqual(
    [...readWages(rows, codes)],
    [
      ['2025', { 11: 3685616 }],
      ['2026', { 11: 3932552 }],
    ],
  );
});

test('two columns without a year, or a wage outside the range, stop the collector', () => {
  const rows = (header, wage) => [{ A: 'Tahun 2026' }, header, { A: 'Aceh', B: wage }, { A: 'Rata-rata', B: wage }];

  assert.throws(() => readWages(rows({ A: 'Provinsi', B: 'UMP', C: 'UMP baru' }, 3932552), codes), /not one column/);
  assert.throws(() => readWages(rows({ A: 'Provinsi', B: 'UMP' }, 393255), codes), /Unexpected wage 393255/);
});

const provinces = [
  { code: '11', name: 'Aceh' },
  { code: '34', name: 'DI Yogyakarta' },
];
const fileAbout = (title, years) => ({ title, wages: new Map(Object.entries(years)) });
const older = fileAbout('UMP Nasional Tahun 2024-2025', { 2024: { 11: 1 }, 2025: { 11: 2, 34: 2 } });
const newer = fileAbout('Upah Minimum Provinsi (UMP) Tahun 2026', { 2026: { 11: 3, 34: 3 } });

test('a newer file corrects an older one, and a province can start later', () => {
  const correction = fileAbout('Upah Minimum Provinsi (UMP) Tahun 2025', { 2025: { 11: 5, 34: 2 } });

  assert.deepEqual(mergeFiles([older, newer, correction], provinces, [{ year: '2025', 11: '2', 34: '' }]), [
    { year: '2024', 11: 1 },
    { year: '2025', 11: 5, 34: 2 },
    { year: '2026', 11: 3, 34: 3 },
  ]);
});

test('files with a wrong or a missing year, or without a saved number, are not merged', () => {
  const wrongYear = fileAbout('Upah Minimum Provinsi (UMP) Tahun 2026', { 2025: { 11: 3, 34: 3 } });
  const incomplete = fileAbout('Upah Minimum Provinsi (UMP) Tahun 2026', { 2026: { 11: 3 } });
  const later = fileAbout('Upah Minimum Provinsi (UMP) Tahun 2027', { 2027: { 11: 3, 34: 3 } });

  assert.throws(() => mergeFiles([older, wrongYear], provinces, []), /has the wages of 2025/);
  assert.throws(() => mergeFiles([older, incomplete], provinces, []), /2026 has no wage for DI Yogyakarta/);
  assert.throws(() => mergeFiles([older, later], provinces, []), /A year is missing/);
  assert.throws(() => mergeFiles([newer], provinces, [{ year: '2025', 11: '2' }]), /no longer have the wages of 2025/);
  assert.throws(() => mergeFiles([older, newer], provinces, [{ year: '2024', 34: '2' }]), /of 2024 for 34/);
  assert.throws(() => mergeFiles([], provinces, []), /no wage for Aceh/);
});
