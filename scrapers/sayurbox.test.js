import assert from 'node:assert/strict';
import test from 'node:test';
import { checkJump, collect, readPrice } from './sayurbox.js';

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
  assert.throws(() => readPrice(page({ price: 0 }), product), /No price/);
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
  const check = (amount, price) => checkJump({ food: 'bawang-merah', amount, price }, saved, 1);

  assert.throws(() => check('1', 446_000), /jumped/);
  assert.throws(() => check('1', 1), /jumped/);
  check('1', 90_000);
  check('0.2', 8900);
  check('1', null);
});

test('the first price of a food is compared with the survey', () => {
  const check = (price, survey) => checkJump({ food: 'gula-premium', amount: '1', price }, [], survey);

  check(19_000, '20550');
  assert.throws(() => check(190_000, '20550'), /jumped/);
  assert.throws(() => check(19_000, undefined), /jumped/);
});

test('one failure does not lose the other prices, and a second run only asks for what is missing', async () => {
  const other = { food: 'b', sku: '1', slug: 'other', shop_name: 'Bawang Merah | 100 g', amount: '0.1' };
  const products = [{ ...product, food: 'a', slug: 'broken', amount: '1' }, other];
  const asked = [];
  const run = (saved, pages) =>
    collect({
      date: '2026-12-26',
      products,
      saved,
      getPage: async (slug) => {
        asked.push(slug);

        return pages[slug];
      },
      getSurveyPrice: async () => '44000',
    });

  const old = { date: '2026-12-25', food: 'a', sku: '2', amount: '1', price: '44000' };
  const first = await run([old], { broken: '<html></html>', other: page() });

  assert.deepEqual(first.errors, ['a: No product data on the page']);
  assert.deepEqual(
    first.rows.map(({ date, food, price }) => [date, food, price]),
    [
      ['2026-12-25', 'a', '44000'],
      ['2026-12-26', 'b', 4450],
    ],
  );

  asked.length = 0;
  const second = await run(first.rows, { broken: page({ stockAvailable: 0 }) });

  assert.deepEqual(asked, ['broken']);
  assert.deepEqual(second.errors, []);
  assert.deepEqual(
    second.rows.map(({ food, price }) => [food, price]),
    [
      ['a', '44000'],
      ['b', 4450],
      ['a', null],
    ],
  );
  // The empty row of a product that is back in stock is replaced.
  assert.equal((await run(second.rows, { broken: page() })).rows.length, 3);
});
