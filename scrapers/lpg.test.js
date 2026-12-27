import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { addPrices, readList, readPrice, update } from './lpg.js';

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
const prices = (small, large = 230_000) => ({ 5.5: { 31: small, 53: null }, 12: { 31: large, 53: null } });

test('a list has its date and the price of each cylinder in each region', () => {
  assert.deepEqual(readList(page(ROWS), REGIONS), { date: '2026-09-16', prices: prices(107_000) });
});

test('a page with another form gives no prices', () => {
  assert.throws(() => readList(page(ROWS.slice(1)), REGIONS), /Other regions/);
  assert.throws(() => readList(page(ROWS, 'Harga terbaru'), REGIONS), /has no date/);
  assert.throws(() => readList(page([ROWS[0], { ...ROWS[1], other: ' 50,000 ' }]), REGIONS), /other columns/);
  assert.throws(() => readList({ data: { content: {} } }, REGIONS), /other parts/);

  for (const day of ['99 Oktober 2026', '31 Februari 2027', '1 Foo 2027']) {
    assert.throws(() => readList(page(ROWS, `Update per tanggal ${day}`), REGIONS), /has no date/, day);
  }
});

test('a large cylinder costs more than a small one, and both have a price or none', () => {
  for (const [large, small] of [
    [' 114,000 ', ' 240,000 '],
    [' *) ', ' 114,000 '],
    [' 240,000 ', ' *) '],
  ]) {
    assert.throws(() => readList(page([row(REGIONS[1].source_name, large, small), ROWS[1]]), REGIONS), /cylinder/);
  }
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

const SAVED = [
  { from: '2026-04-18', size: '5.5', 31: '107000', 53: '' },
  { from: '2026-04-18', size: '12', 31: '228000', 53: '' },
];

test('a changed price adds a row for each size, the same prices do not', () => {
  const rows = addPrices(SAVED, prices(107_000), '2026-09-16');

  assert.deepEqual(
    rows.map((item) => [item.from, item.size, Number(item['31'])]),
    [
      ['2026-04-18', '5.5', 107_000],
      ['2026-04-18', '12', 228_000],
      ['2026-09-16', '5.5', 107_000],
      ['2026-09-16', '12', 230_000],
    ],
  );
  assert.equal(addPrices(rows, prices(107_000), '2026-10-01'), rows);
  assert.equal(addPrices(rows, prices(108_000), '2026-09-16').length, 4);
  assert.throws(() => addPrices(rows, prices(230_000, 500_000), '2026-10-01'), /from 107000 to 230000/);
  assert.throws(() => addPrices(rows, prices(null, null), '2026-10-01'), /to null/);
});

test('the files change only with a good list, and the update fails when nothing arrives from home', async () => {
  const directory = `${await mkdtemp(path.join(tmpdir(), 'lpg-'))}/`;
  const read = async (name) => readFile(`${directory}${name}`, 'utf8');
  const arrive = async (text, checked, rows = ROWS) => {
    await writeFile(`${directory}source/page.json`, JSON.stringify(page(rows, `Update per tanggal ${text}`)));
    await writeFile(`${directory}source/checked.txt`, `${checked}\n`);
  };
  const dearer = [ROWS[0], row('Prov. DKI Jakarta', ' 231,000 ', ' 108,000 ')];

  await mkdir(`${directory}source`);
  await writeFile(`${directory}regions.csv`, 'code,source_name\n31,Prov. DKI Jakarta\n53,Prov. Nusa Tenggara Timur\n');
  await writeFile(`${directory}prices.csv`, 'from,size,31,53\n2026-04-18,5.5,107000,\n2026-04-18,12,228000,\n');
  await writeFile(`${directory}list.json`, '{"date":"2026-04-18","seen":"2026-09-14"}\n');

  await arrive('16 September 2026', '2026-09-16');
  await update(directory, '2026-09-16');
  assert.match(await read('prices.csv'), /2026-09-16,5\.5,107000,\n2026-09-16,12,230000,\n$/);

  // A newer list with the same prices.
  await arrive('1 Oktober 2026', '2026-10-01');
  await update(directory, '2026-10-01');
  assert.equal((await read('prices.csv')).split('\n').length, 6);
  assert.equal(await read('list.json'), '{"date":"2026-10-01","seen":"2026-10-01"}\n');

  const before = [await read('prices.csv'), await read('list.json')];

  for (const [text, rows] of [
    ['16 September 2062', dearer],
    ['16 September 2026', dearer],
    ['2 Oktober 2026', [ROWS[0], row('Prov. DKI Jakarta', ' 23,000 ', ' 10,700 ')]],
  ]) {
    await arrive(text, '2026-10-05', rows);
    await assert.rejects(update(directory, '2026-10-05'));
    assert.deepEqual([await read('prices.csv'), await read('list.json')], before);
  }

  // A list that starts tomorrow waits, and then nothing new has to arrive.
  await arrive('6 Oktober 2026', '2026-10-05', dearer);
  await update(directory, '2026-10-05');
  assert.deepEqual([await read('prices.csv'), await read('list.json')], before);
  await update(directory, '2026-10-06');
  assert.match(await read('prices.csv'), /2026-10-06,5\.5,108000,/);
  assert.equal(await read('list.json'), '{"date":"2026-10-06","seen":"2026-10-06"}\n');
  await writeFile(`${directory}prices.csv`, before[0]);
  await writeFile(`${directory}list.json`, before[1]);

  // Other prices with the same date count since the day when we saw them.
  await arrive('1 Oktober 2026', '2026-10-05', dearer);
  await update(directory, '2026-10-05');
  assert.match(await read('prices.csv'), /2026-10-05,5\.5,108000,/);

  // Then Pertamina also changes the date, to one before that day.
  await arrive('3 Oktober 2026', '2026-10-06');
  await update(directory, '2026-10-06');
  assert.match(await read('prices.csv'), /2026-10-05,5\.5,107000,\n2026-10-05,12,230000,\n$/);
  assert.doesNotMatch(await read('prices.csv'), /108000/);
  await assert.rejects(update(directory, '2026-10-22'), /last checked the prices on 2026-10-06/);
  await rm(directory, { recursive: true });
});
