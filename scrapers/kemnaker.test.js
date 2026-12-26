import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { readSheet, readWages } from './kemnaker.js';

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
