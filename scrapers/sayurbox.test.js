import assert from 'node:assert/strict';
import test from 'node:test';
import { readPrice } from './sayurbox.js';

const page = (variant, lat = '-6.3033181') => `<script>
      window.WWW_GRAPHQL_STATE = ${JSON.stringify({
        ROOT_QUERY: { [`deliveryConfig({"lat":"${lat}","lng":"106.8908002"})`]: {} },
        'Product:1': { displayName: 'Bawang Merah' },
        'ProductVariant:1': { skuCode: '1', price: 4450, stockAvailable: 9 },
        'ProductVariant:2': { skuCode: '2', price: 44600, stockAvailable: 3, ...variant },
      })};
    </script>`;

test('the price of the chosen package is read', () => {
  assert.equal(readPrice(page(), '2'), 44600);
});

test('a product that is out of stock has no price', () => {
  assert.equal(readPrice(page({ stockAvailable: 0 }), '2'), null);
});

test('a price for another city, a missing package and a changed page stop the reading', () => {
  assert.throws(() => readPrice(page({}, '-7.2575'), '2'), /not in Jakarta/);
  assert.throws(() => readPrice(page(), '3'), /No price/);
  assert.throws(() => readPrice('<html></html>', '2'), /No product data/);
});
