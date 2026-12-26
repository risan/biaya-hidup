import assert from 'node:assert/strict';
import test from 'node:test';
import { readDecision, withoutDecision } from './decisions.js';

const REGENCIES = [
  { code: '36.03', name: 'Kab. Tangerang', region: 'Kabupaten Tangerang' },
  { code: '36.71', name: 'Kota Tangerang', region: 'Kota Tangerang' },
  { code: '36.74', name: 'Kota Tangerang Selatan', region: 'Kota Tangerang Selatan' },
];
const DECISION = { year: 2026, number: '561.7/Kep.862-Kesra/2025', without: [] };
const head = 'NOMOR : 561.7/Kep.862-\nKesra/2025 TENTANG UPAH MINIMUM TAHUN 2026\n';
const table = `NO KABUPATEN/KOTA UMK 2026 UMK 2025
1. Kabupaten Tangerang Rp.5.210.377.00 Rp4.901.117,00 6,31%
2 DAERAH KOTA
TANGERANG 5.399.405,69
3. Kota Tangerang
Selatan 5.247.870
`;
const read = (text, changes = {}, lowest = 3_100_881.4) =>
  readDecision(text, { ...DECISION, ...changes }, REGENCIES, lowest);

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

test('another decision, or one about another year, is refused', () => {
  assert.throws(() => read(table), /not decision/);
  assert.throws(() => read(head + table, { year: 2027 }), /not decision/);
});

test('a place is in the table, or we know that it has no wage of its own', () => {
  const shorter = head + table.slice(0, table.indexOf('3. '));

  assert.throws(() => read(shorter), /Kota Tangerang Selatan/);
  assert.equal(read(shorter, { without: ['36.74'] }).size, 2);
  assert.throws(() => read(head + table, { without: ['36.74'] }), /Kota Tangerang Selatan/);
});

test('a wage that is not higher than the one of the province is refused', () => {
  assert.throws(() => read(head + table, {}, 5_210_377), /Unexpected wage 5210377 for Kab. Tangerang/);
  assert.throws(() => read(head + table.replace('5.247.870', '52.247.870')), /Unexpected wage 52247870/);
});

test('a province with a decision of last year needs one of this year', () => {
  const decisions = [
    { province: '32', year: 2025 },
    { province: '32', year: 2026 },
    { province: '33', year: 2026 },
    { province: '33', year: 2027 },
  ];

  assert.deepEqual(withoutDecision(decisions, 2027), ['32']);
  assert.deepEqual(withoutDecision(decisions, 2026), []);
});
