import assert from 'node:assert/strict';
import test from 'node:test';
import { readTable } from './bps.js';

const names = new Map([
  ['48', { code: '32.73', name: 'KOTA BANDUNG' }],
  ['151', { code: '00', name: 'INDONESIA' }],
]);
const table = { id: 2250, part: 'Makanan, Minuman dan Tembakau', year: 2026 };
const answer = (changes = {}) => ({
  var: [{ val: 2250, label: 'Inflasi Tahunan' }],
  turvar: [
    { val: 1551, label: 'Makanan, Minuman dan Tembakau' },
    { val: 1552, label: 'Makanan' },
  ],
  tahun: [{ val: 126, label: '2026' }],
  turtahun: [
    { val: 1, label: 'Januari' },
    { val: 12, label: 'Desember' },
    { val: 13, label: 'Tahunan' },
  ],
  vervar: [
    { val: 48, label: 'KOTA BANDUNG ' },
    { val: 151, label: 'INDONESIA' },
  ],
  // Bandung in January, its part "Makanan", Indonesia in January, and Bandung in the whole year.
  datacontent: { 48225015511261: 0, 48225015521261: 5, 151225015511261: -0.5, 482250155112613: 9 },
  ...changes,
});

test('a table becomes changes by month and region code, without its parts and the whole year', () => {
  assert.deepEqual([...readTable(answer(), names, table)], [['2026-01', { 32.73: 0, '00': -0.5 }]]);
});

test('another table, place, year or month stops the update', () => {
  for (const [changes, message] of [
    [{ var: [{ val: 2251, label: 'Inflasi Tahunan' }] }, /Table 2250 is not/],
    [{ turvar: [{ val: 1551, label: 'Pakaian' }] }, /Table 2250 is not/],
    [{ tahun: [{ val: 125, label: '2025' }] }, /of 2025/],
    [{ vervar: [{ val: 48, label: 'KOTA BOGOR' }] }, /Place 48/],
    [{ vervar: [{ val: 49, label: 'KOTA BANDUNG' }] }, /Place 49/],
    [{ turtahun: [{ val: 1, label: 'Triwulan I' }] }, /Month 1/],
    [{ datacontent: { 48225015511261: 1000 } }, /Unexpected change/],
    [{ datacontent: { 48225015511261: '2,5' } }, /Unexpected change/],
  ]) {
    assert.throws(() => readTable(answer(changes), names, table), message);
  }
});

test('Dili is left out', () => {
  const vervar = [{ val: 5400, label: 'DILI' }];

  assert.equal(readTable(answer({ vervar }), names, table).size, 0);
});
