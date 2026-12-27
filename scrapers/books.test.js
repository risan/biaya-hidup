import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseCsv } from '../src/lib/csv.js';
import { BOOKS, findBook, namesOf, pageOf, readTable, titleOf } from './books.js';

const places = parseCsv(await readFile(new URL('../data/inflation/places.csv', import.meta.url), 'utf8'));
const names = namesOf(places);
const [homes, services] = BOOKS;
const [contract, monthly] = homes.files[0].tables.map(({ title }) => ({ ...homes.files[0], title, year: 2025 }));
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

test('a place without a price, and one with a note of BPS after its name, are read too', () => {
  const pages = pagesOf(contract, (row, index) => {
    if (index === 4) {
      return row.replaceAll(/ \d+\.\d{3}/g, ' ...');
    }

    return index === 5 ? row.replace(/(?= 505\.000)/, ' 1') : row.replace(/^(24 \D+)/, (name) => `${name.trim()}1 `);
  });
  const prices = readTable(pages, names, { ...contract, hasGaps: true });

  assert.equal(Object.keys(prices).length, 150);
  // Each place has a rent, so an empty row there is a mistake.
  assert.throws(() => readTable(pages, names, contract), /Unexpected prices/);
  assert.deepEqual(
    known.slice(4, 6).map(({ code }) => prices[code]),
    [null, 505_000],
  );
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
  // Without the price of a month, the average can be about the other months, or a mistake.
  assert.throws(read(only(4, (row) => row.replace('504.000', '...'))), /Unexpected prices/);
});

test('a book that is not there yet can wait until September, but one with another title cannot', () => {
  const book = { title: ` ${titleOf(services, 2026)}`, pub_id: '1fc526b3d52e2be1deefb840', rl_date: '2027-06-08' };
  const renamed = { ...book, title: titleOf(services, 2026).replace('150', '160') };

  assert.equal(findBook([renamed, book], services, { year: 2026, month: 9 }), book);
  assert.equal(findBook([], services, { year: 2026, month: 8 }), null);
  assert.throws(() => findBook([], services, { year: 2026, month: 9 }), /Pendidikan of 2026, but: nothing/);
  assert.throws(() => findBook([renamed], services, { year: 2026, month: 6 }), /but: Harga Konsumen .* 160 Kab/);
  assert.equal(pageOf(book), 'https://www.bps.go.id/id/publication/2027/06/08/1fc526b3d52e2be1deefb840');
  assert.throws(() => pageOf({ ...book, rl_date: '' }), /Unexpected book/);
});
