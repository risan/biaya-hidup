import assert from 'node:assert/strict';
import test from 'node:test';
import { checkFoods, readAnswer, startOf } from './sp2kp.js';

const names = new Map([
  ['32.04', 'Kab. Bandung'],
  ['32.73', 'Kota Bandung'],
]);
const asked = { province: '32', from: '2026-12-21', to: '2027-01-02' };
const region = (kode, wilayah, prices) => ({
  kode,
  wilayah,
  daftarHarga: Object.entries(prices).map(([date, harga]) => ({ date, harga })),
});
const read = (kode, wilayah, prices, range = asked) => readAnswer([region(kode, wilayah, prices)], names, range);

test('an answer becomes prices by day and region code, also over New Year', () => {
  const days = readAnswer(
    [
      region('3273', 'Kota Bandung', { '2026-12-21': 13_938, '2026-12-22': 0, '2027-01-02': null }),
      region('3204', 'Kab. Bandung', { '2026-12-21': 13_500, '2027-01-02': 13_600 }),
    ],
    names,
    asked,
  );

  assert.deepEqual(
    [...days],
    [
      ['2026-12-21', { 32.73: 13_938, 32.04: 13_500 }],
      ['2027-01-02', { 32.04: 13_600 }],
    ],
  );
});

test('a region with another name or number stops the reading', () => {
  const prices = { '2026-12-21': 1000 };

  assert.throws(() => read('3204', 'Kota Bandung', prices), /"Kota Bandung", not "Kab. Bandung"/);
  assert.throws(() => read('3299', 'Kota Baru', prices), /3299/);
  assert.throws(() => read('3273', 'Kota Bandung', prices, { ...asked, province: '33' }), /in 33/);
});

test('a day that nobody asked for and a strange price stop the reading', () => {
  for (const day of ['2026-12-20', '2027-01-03', '2026-12-32', '21/12/2026']) {
    assert.throws(() => read('3273', 'Kota Bandung', { [day]: 1000 }), /Unexpected day/, day);
  }

  assert.throws(() => read('3273', 'Kota Bandung', { '2026-12-21': '13.938' }), /Unexpected price/);
  assert.throws(() => read('3273', 'Kota Bandung', { '2026-12-21': -5 }), /Unexpected price/);
});

test('a food with another name or unit is an error', () => {
  const foods = [{ source_id: '25', source_name: 'Telur Ayam Ras', unit: 'kg' }];
  const row = { variant_id: 25, variant: 'Telur Ayam Ras', satuan: 'kg', kuantitas: 1 };

  checkFoods(foods, [row]);
  assert.throws(() => checkFoods(foods, [{ ...row, variant: 'Telur Ayam Kampung' }]), /is not "Telur Ayam Ras"/);
  assert.throws(() => checkFoods(foods, [{ ...row, satuan: 'butir' }]), /per butir/);
  assert.throws(() => checkFoods(foods, [{ ...row, variant_id: 26 }]), /is not/);
  assert.throws(() => checkFoods(foods, []), /No prices/);
});

test('the download starts two weeks before the last prices, but asks for no more days than the ministry answers', () => {
  assert.equal(startOf('2026-12-28', '2026-12-29'), '2026-12-14');
  assert.equal(startOf('2026-10-15', '2026-12-29'), '2026-10-01');
  assert.equal(startOf('2025-01-01', '2026-12-29'), '2025-12-29');
});
