import assert from 'node:assert/strict';
import test from 'node:test';
import { lastDay, mergeDays, readTable, splitRange, toCsv } from './pihps.js';

const codes = new Map([
  ['Aceh|Kota Banda Aceh', '11.71'],
  ['Banten|Kota Serang', '36.73'],
]);
const row = (level, name, prices) => ({ no: '1', level, name, ...prices });

test('a table becomes prices by day and region code', () => {
  const days = readTable(
    [
      row(0, 'Semua Provinsi', { '23/12/2026': '15,150', '24/12/2026': '15,100' }),
      row(1, 'Aceh', { '23/12/2026': '15,200', '24/12/2026': '-' }),
      row(2, 'Kota Banda Aceh ', { '23/12/2026': '15,200', '24/12/2026': '-' }),
      row(1, 'Banten', { '23/12/2026': '15,000', '24/12/2026': '15,100' }),
      row(2, 'Kota Serang', { '23/12/2026': '0', '24/12/2026': '15,100' }),
    ],
    codes,
  );

  assert.equal(toCsv(days), 'date,official,11.71,36.73\n2026-12-23,15150,15200,\n2026-12-24,15100,,15100\n');
});

test('a test row of the source is left out, and a wrong price stays', () => {
  const days = readTable(
    [
      row(1, 'Dum', { '08/06/2021': '9,000' }),
      row(2, 'Dum', { '08/06/2021': '9,000' }),
      row(1, 'Aceh', {}),
      row(2, 'Kota Banda Aceh', { '08/06/2021': '100' }),
    ],
    codes,
  );

  assert.equal(toCsv(days), 'date,11.71\n2021-06-08,100\n');
});

test('an unknown city or a strange price stops the update', () => {
  const read = (name, price) => () => readTable([row(1, 'Aceh', {}), row(2, name, { '23/12/2026': price })], codes);

  assert.throws(read('Kota Baru', '15,000'), /Unknown city Kota Baru in Aceh/);
  assert.throws(read('Kota Banda Aceh', '15.000,00'), /Unexpected price/);
  assert.throws(() => readTable([row(0, 'Semua Provinsi', { '31/11/2026': '15,000' })], codes), /Unexpected date/);
});

test('a new download adds and corrects prices, and removes none', () => {
  const saved = new Map([
    ['2026-12-22', { official: 100, 11.71: 100 }],
    ['2026-12-23', { official: 100, 11.71: 100, 36.73: 100 }],
  ]);
  const found = new Map([
    ['2026-12-23', { official: 110, 11.71: 120 }],
    ['2026-12-24', { 36.73: 130 }],
  ]);

  assert.equal(
    toCsv(mergeDays(saved, found)),
    'date,official,11.71,36.73\n2026-12-22,100,100,\n2026-12-23,110,120,100\n2026-12-24,,,130\n',
  );
});

test('a long range is split, and each part stays in one year', () => {
  assert.deepEqual(splitRange('2025-10-01', '2026-01-02'), [
    ['2025-10-01', '2025-12-31'],
    ['2026-01-01', '2026-01-02'],
  ]);
  assert.deepEqual(splitRange('2026-12-24', '2026-12-24'), [['2026-12-24', '2026-12-24']]);
});

test('one food that stopped arriving is noticed after the longest holiday, and so is a wrong day', () => {
  const last = (...days) => lastDay(days, '2026-12-29');

  assert.equal(last('2026-12-29', '2026-12-19'), '2026-12-19');
  assert.throws(() => last('2026-12-29', '2026-12-18'), /since 2026-12-18/);
  assert.throws(() => last('2026-12-29', ''), /no new prices/);
  assert.throws(() => last('2026-12-29', '2026-12-30'), /after today/);
});
