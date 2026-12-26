import assert from 'node:assert/strict';
import test from 'node:test';
import { checkFoods, readAnswer } from './sp2kp.js';

const codes = new Set(['32.04', '32.73']);
const region = (kode, ...prices) => ({
  kode,
  wilayah: 'Kota Bandung',
  daftarHarga: prices.map((harga, index) => ({ date: `2026-12-2${index + 1}`, harga })),
});

test('an answer becomes prices by day and region code', () => {
  const days = readAnswer([region('3273', 13_938, 0, null), region('3204', 13_500, 13_600)], '32', codes);

  assert.deepEqual(
    [...days],
    [
      ['2026-12-21', { 32.73: 13_938, 32.04: 13_500 }],
      ['2026-12-22', { 32.04: 13_600 }],
    ],
  );
});

test('an unknown region, a region of another province and a strange price stop the reading', () => {
  assert.throws(() => readAnswer([region('3299', 1000)], '32', codes), /Unknown region 3299/);
  assert.throws(() => readAnswer([region('3273', 1000)], '33', codes), /Unknown region 3273/);
  assert.throws(() => readAnswer([region('3273', '13.938')], '32', codes), /Unexpected price/);
  assert.throws(() => readAnswer([region('3273', -5)], '32', codes), /Unexpected price/);
});

test('a food with another name or unit is an error', () => {
  const foods = [{ source_id: '25', source_name: 'Telur Ayam Ras', unit: 'kg' }];
  const row = { variant_id: 25, variant: 'Telur Ayam Ras', satuan: 'kg', kuantitas: 1 };

  checkFoods(foods, [row]);
  assert.throws(() => checkFoods(foods, [{ ...row, variant: 'Telur Ayam Kampung' }]), /is not "Telur Ayam Ras"/);
  assert.throws(() => checkFoods(foods, [{ ...row, satuan: 'butir' }]), /per butir/);
  assert.throws(() => checkFoods(foods, []), /is not/);
});
