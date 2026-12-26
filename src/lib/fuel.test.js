import assert from 'node:assert/strict';
import test from 'node:test';
import { fuelHistory, fuelPrice, isUnseen } from './fuel-prices.js';
import { fuelRegionOf, fuelRegions, fuels, priceGroups } from './fuel.js';

test('the history joins equal prices, and shows the time without data', () => {
  const rows = [
    { from: '2024-01-01', until: '2024-01-31', 11: '13000', 31: '12000' },
    { from: '2024-02-01', until: '2024-02-29', 11: '13000', 31: '12500' },
    { from: '2024-06-01', until: '2024-06-30', 11: '13000', 31: '' },
    { from: '2024-07-01', until: '', 11: '14000', 31: '12500' },
  ];

  assert.deepEqual(fuelHistory(rows, '11'), [
    { from: '2024-07-01', until: '', price: 14_000 },
    { from: '2024-06-01', until: '2024-06-30', price: 13_000 },
    { from: '2024-03-01', until: '2024-05-31', price: null },
    { from: '2024-01-01', until: '2024-02-29', price: 13_000 },
  ]);
  // Not on the list in June.
  assert.deepEqual(fuelHistory(rows, '31')[1], { from: '2024-03-01', until: '2024-06-30', price: null });
  assert.equal(fuelPrice(rows.slice(0, 3), '31'), null);
});

test('an empty cell of a complete list is a fuel that is not sold, also after more changes elsewhere', () => {
  const rows = [
    { from: '2025-02-01', until: '2025-02-10', 51: '13700', 81: '' },
    { from: '2026-09-02', until: '2026-12-31', 51: '', 81: '' },
    { from: '2027-01-01', until: '2027-01-31', 51: '', 81: '' },
    { from: '2027-02-01', until: '', 51: '14000', 81: '' },
  ];
  const older = [
    { from: '2025-02-11', until: '2026-09-01', price: null },
    { from: '2025-02-01', until: '2025-02-10', price: 13_700 },
  ];

  assert.deepEqual(fuelHistory(rows, '51'), [
    { from: '2027-02-01', until: '', price: 14_000 },
    { from: '2026-09-02', until: '2027-01-31', price: null, isNotSold: true },
    ...older,
  ]);
  assert.deepEqual(fuelHistory([rows[0], { ...rows[1], until: '' }], '51'), [
    { from: '2026-09-02', until: '', price: null, isNotSold: true },
    ...older,
  ]);
  assert.deepEqual(fuelHistory(rows, '81'), []);
});

test('after 15 days without a check, nobody knows the prices', () => {
  assert.equal(isUnseen('2026-12-01', '2026-12-16'), false);
  assert.equal(isUnseen('2026-12-01', '2026-12-17'), true);
  assert.equal(isUnseen('', '2026-12-17'), true);
});

test('Batam has a price of its own, and other cities have the one of their province', () => {
  assert.equal(fuelRegionOf({ code: '21.71', provinceCode: '21' }), '21.71');
  assert.equal(fuelRegionOf({ code: '21.72', provinceCode: '21' }), '21');
  assert.equal(fuelRegions.length, 40);
});

test('the rows of each fuel follow each other, and the last one still counts', () => {
  for (const { id, rows } of fuels) {
    for (const [index, { from, until }] of rows.entries()) {
      const next = rows[index + 1];

      assert.ok(next ? from <= until && until < next.from : until === '', `${id} ${from}`);
    }

    assert.ok(priceGroups({ rows }).length, id);
  }
});

// Known from the news of these days.
test('the history has the big changes of 2022', () => {
  const inJakarta = (wanted) => {
    const { rows } = fuels.find(({ id }) => id === wanted);

    return fuelHistory(rows, '31')
      .filter(({ from }) => from < '2022-10-02')
      .map(({ from, price }) => [from, price]);
  };

  assert.deepEqual(inJakarta('pertalite'), [
    ['2022-09-03', 10_000],
    ['2022-03-03', 7650],
  ]);
  assert.deepEqual(inJakarta('pertamax'), [
    ['2022-10-01', 13_900],
    ['2022-09-03', 14_500],
    ['2022-04-01', 12_500],
    ['2022-03-03', 9000],
  ]);
});
