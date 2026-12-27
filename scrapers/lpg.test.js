import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addList, readList, readPrice } from './lpg.js';

const REGIONS = [
  { code: '31', source_name: 'Prov. DKI Jakarta' },
  { code: '53', source_name: 'Prov. Nusa Tenggara Timur' },
];
const row = (name, large, small) => ({
  Wilayah: name,
  'https://example.com/2024/07/lpg-12-kg-slider.webp': large,
  'https://example.com/2024/07/lpg-5-5-kg-slider.webp': small,
});
const page = (rows, text = 'Update per tanggal 16 September 2026') => ({
  data: {
    content: {
      a: { type: { resolvedName: 'Heading' }, props: { text } },
      b: { type: { resolvedName: 'ProductTable' }, props: { items: [{ data: rows }] } },
    },
  },
});
const ROWS = [row('Prov. Nusa Tenggara Timur', ' *) ', ' *) '), row('Prov. DKI Jakarta', ' 230,000 ', ' 107,000 ')];
const list = (date, small, large = 230_000) => ({
  date,
  prices: { 5.5: { 31: small, 53: null }, 12: { 31: large, 53: null } },
});

test('a list has its date and the price of each cylinder in each region', () => {
  assert.deepEqual(readList(page(ROWS), REGIONS), list('2026-09-16', 107_000));
});

test('a page with another form gives no prices', () => {
  assert.throws(() => readList(page(ROWS.slice(1)), REGIONS), /Other regions/);
  assert.throws(() => readList(page(ROWS, 'Harga terbaru'), REGIONS), /has no date/);
  assert.throws(() => readList(page([ROWS[0], { ...ROWS[1], other: ' 50,000 ' }]), REGIONS), /other columns/);
  assert.throws(() => readList({ data: { content: {} } }, REGIONS), /other parts/);
});

test('a price must fit the size of the cylinder', () => {
  assert.equal(readPrice(' *) ', 12), null);

  // The price of 12 kg in the column of 5.5 kg is 41,818 per kg, so only a large mistake is seen here.
  for (const [text, size] of [
    ['', 12],
    ['107.000', 5.5],
    ['11,000', 5.5],
    ['23,000', 12],
  ]) {
    assert.throws(() => readPrice(text, size), /is not a price/, text);
  }
});

test('a changed list adds a row for each size, a list with the same date replaces them', () => {
  const rows = addList(
    [
      { from: '2026-04-18', size: '5.5', 31: '107000', 53: '' },
      { from: '2026-04-18', size: '12', 31: '228000', 53: '' },
    ],
    list('2026-09-16', 107_000),
  );

  assert.deepEqual(
    rows.map((item) => [item.from, item.size, Number(item['31'])]),
    [
      ['2026-04-18', '5.5', 107_000],
      ['2026-04-18', '12', 228_000],
      ['2026-09-16', '5.5', 107_000],
      ['2026-09-16', '12', 230_000],
    ],
  );
  assert.equal(addList(rows, list('2026-10-01', 107_000)), rows);
  assert.equal(addList(rows, list('2026-09-16', 108_000)).length, 4);
  assert.throws(() => addList(rows, list('2026-09-01', 108_000)), /are of 2026-09-01/);
  assert.throws(() => addList(rows, list('2026-10-01', 230_000)), /5.5 kg in 31 went from 107000 to 230000/);
  assert.throws(() => addList(rows, list('2026-10-01', null)), /to null/);
});
