import assert from 'node:assert/strict';
import test from 'node:test';
import { checkJump, mergeRows, readPrice } from './sayurbox.js';

const product = { sku: '2', shop_name: 'Bawang Merah | 1 Kg' };
const page = (variant, [lat, lng] = ['-6.3033181', '106.8908002']) => `<script>
      window.WWW_GRAPHQL_STATE = ${JSON.stringify({
        ROOT_QUERY: { [`deliveryConfig({"lat":"${lat}","lng":"${lng}"})`]: {} },
        'Product:1': { displayName: 'Bawang Merah' },
        'ProductVariant:1': {
          skuCode: '1',
          displayName: 'Bawang Merah',
          variantName: '100 g',
          price: 4450,
          stockAvailable: 9,
        },
        'ProductVariant:2': {
          skuCode: '2',
          displayName: 'Bawang Merah ',
          variantName: '1 Kg',
          price: 44600,
          stockAvailable: 3,
          ...variant,
        },
      })};
    </script>`;

test('the price of the chosen package is read', () => {
  assert.equal(readPrice(page(), product), 44600);
});

test('a product that is out of stock has no price', () => {
  assert.equal(readPrice(page({ stockAvailable: 0 }), product), null);
});

test('a page that has changed is an error, not a product out of stock', () => {
  assert.throws(() => readPrice(page({ stockAvailable: undefined }), product), /no stock/);
  assert.throws(() => readPrice(page({ price: '44600' }), product), /No price/);
  assert.throws(() => readPrice(page({ variantName: '500 g' }), product), /is now "Bawang Merah \| 500 g"/);
  assert.throws(() => readPrice(page(), { ...product, sku: '3' }), /No price/);
  assert.throws(() => readPrice('<html></html>', product), /No product data/);
});

test('a price for another place is an error, also for a city next to Jakarta', () => {
  assert.throws(() => readPrice(page({}, ['-6.2383', '106.9756']), product), /place of delivery/);
});

test('a price that jumps is an error, compared per kg with the last known price', () => {
  const saved = [
    { food: 'bawang-merah', amount: '1', price: '44600' },
    { food: 'bawang-merah', amount: '1', price: '' },
  ];
  const check = (amount, price) => checkJump({ food: 'bawang-merah', amount, price }, saved);

  assert.throws(() => check('1', 446_000), /jumped/);
  assert.throws(() => check('1', 1), /jumped/);
  check('1', 90_000);
  check('0.2', 8900);
  check('1', null);
  checkJump({ food: 'telur-ayam', amount: '1', price: 30_000 }, saved);
});

test('a second run on the same day replaces the prices, and keeps those that it did not find', () => {
  const row = (date, food, price) => ({ date, food, price });
  const saved = [row('2026-12-25', 'a', '1'), row('2026-12-26', 'a', '2'), row('2026-12-26', 'b', '3')];

  assert.deepEqual(mergeRows(saved, [row('2026-12-26', 'a', 4)]), [
    row('2026-12-25', 'a', '1'),
    row('2026-12-26', 'b', '3'),
    row('2026-12-26', 'a', 4),
  ]);
});
