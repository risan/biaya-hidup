import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseCsv } from '../src/lib/csv.js';
import { namesOf, readTable, TABLES } from './rent.js';

const places = parseCsv(await readFile(new URL('../data/inflation/places.csv', import.meta.url), 'utf8'));
const names = namesOf(places);
const [contract, monthly] = TABLES.map(({ title }) => ({ title, year: 2025 }));
const known = places.filter(({ code, yearly_id: id }) => id && code !== '00');
const rupiah = (value) => value.toLocaleString('id-ID');

// The pages of a table as the PDF reader gives them, with 31 places on each.
function pagesOf({ title, year }, change = (row) => row) {
  const rows = known.map(({ yearly_name: name }, index) => {
    const price = 500_000 + index * 1000;

    return change(`${index + 1} ${name[0]}${name.slice(1).toLowerCase()}${` ${rupiah(price)}`.repeat(13)}`, index);
  });

  return Array.from({ length: 5 }, (_, page) =>
    [page ? 'Lanjutan Tabel 1' : `Tabel ${title}, ${year}`, ...rows.slice(page * 31, (page + 1) * 31), 'Des Dec'].join(
      '\n',
    ),
  );
}

test('a name with "Kota" or "Kab." in front is the same place, but not when there are two', () => {
  assert.equal(names.get('KABACEHTENGAH'), '11.04');
  assert.equal(names.get('MEULABOH'), '11.05');
  assert.equal(names.get('DKIJAKARTA'), '31');
  assert.equal(names.get('KOTABANDUNG'), '32.73');
  assert.equal(names.get('KABBANDUNG'), '32.04');
  assert.equal(names.get('BANDUNG'), undefined);
});

test('each table has the average of the year in 150 places', () => {
  const pages = [`Daftar tabel\n${contract.title}, 2025 ... 1`, ...pagesOf(contract), ...pagesOf(monthly)];
  const prices = readTable(pages, names, contract);

  assert.equal(Object.keys(prices).length, 150);
  assert.equal(prices['11.04'], 500_000);
  assert.deepEqual(readTable(pages, names, monthly), prices);
});

test('a table with a wrong year, place or price is not saved', () => {
  const read = (change) => () => readTable(pagesOf(contract, change), names, contract);
  const only = (wanted, replace) => (row, index) => (index === wanted ? replace(row) : row);

  assert.throws(() => readTable(pagesOf(contract), names, { ...contract, year: 2026 }), /no table/);
  assert.throws(read(only(4, () => '')), /Row 5 of/);
  assert.throws(read(only(149, () => '')), /149 places/);
  assert.throws(read(only(4, (row) => row.replace(/ .*? 5/, ' Kota lain 5'))), /Row 5 of .* Kota lain/);
  // A number of another column would change the average.
  assert.throws(read(only(4, (row) => row.replace(/[\d.]+$/, '600.000'))), /Unexpected prices/);
  assert.throws(read(only(4, (row) => row.replaceAll('504.000', '5.000'))), /Unexpected prices/);
});
