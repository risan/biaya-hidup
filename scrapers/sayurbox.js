// Daily prices of some foods in Sayurbox, an online shop, for a comparison with the survey in Jakarta.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';

const DATA = new URL('../data/shop/', import.meta.url).pathname;
const COLUMNS = ['date', 'food', 'sku', 'amount', 'price'];
const PAUSE = 3000;
// Prices depend on the place of delivery. A visitor without an address gets this place in Jakarta.
const JAKARTA = { lat: -6.303, lng: 106.891 };
const MAX_DEGREES = 0.02;

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// The page has its data as JSON in a script. Returns null when the product is out of stock.
export function readPrice(html, { sku, shop_name: shopName }) {
  const json = html.match(/window\.WWW_GRAPHQL_STATE\s*=\s*(\{.*\})/)?.[1];

  if (!json) {
    throw new Error('No product data on the page');
  }

  const state = JSON.parse(json);
  const [, lat, lng] =
    Object.keys(state.ROOT_QUERY)
      .join()
      .match(/deliveryConfig\(\{"lat":"([-\d.]+)","lng":"([-\d.]+)"/) ?? [];

  if (!(Math.abs(lat - JAKARTA.lat) < MAX_DEGREES && Math.abs(lng - JAKARTA.lng) < MAX_DEGREES)) {
    throw new Error(`The place of delivery has changed: ${lat}, ${lng}`);
  }

  const variant = Object.values(state).find(({ skuCode }) => skuCode === sku);

  if (!Number.isInteger(variant?.price) || !Number.isInteger(variant.stockAvailable)) {
    throw new Error('No price or no stock');
  }

  const name = `${variant.displayName} | ${variant.variantName}`.replace(/\s+/g, ' ').trim();

  // The name has the size of the pack, and the price per kg depends on it.
  if (name !== shopName) {
    throw new Error(`The product is now "${name}"`);
  }

  return variant.stockAvailable > 0 ? variant.price : null;
}

// The same limits as for the typing errors of the survey.
export function checkJump(row, saved) {
  const last = saved.findLast(({ food, price }) => food === row.food && price);
  const change = last ? row.price / row.amount / (last.price / last.amount) : 1;

  if (row.price !== null && (change > 2.5 || change < 0.4)) {
    throw new Error(`The price jumped to ${row.price}`);
  }
}

// A second run on the same day replaces the rows of that day.
export const mergeRows = (saved, found) => [
  ...saved.filter((row) => !found.some(({ date, food }) => row.date === date && row.food === food)),
  ...found,
];

async function download(slug) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(`https://www.sayurbox.com/product/${slug}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; price-research)' },
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.text();
    } catch (error) {
      if (attempt === 3) {
        throw error;
      }

      await wait(PAUSE);
    }
  }
}

async function main() {
  const date = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const products = parseCsv(await readFile(`${DATA}products.csv`, 'utf8'));
  const saved = parseCsv(await readFile(`${DATA}prices.csv`, 'utf8'));
  const found = [];

  for (const product of products) {
    const { food, sku, slug, amount } = product;

    try {
      const row = { date, food, sku, amount, price: readPrice(await download(slug), product) };

      checkJump(row, saved);
      found.push(row);
      console.log(`${food}: ${row.price ?? 'out of stock'}`);
    } catch (error) {
      // The other prices of the day are still saved, but the run fails, so that GitHub sends a message.
      console.error(`${food}: ${error.message}`);
      process.exitCode = 1;
    }

    await wait(PAUSE);
  }

  const rows = mergeRows(saved, found).map((row) => COLUMNS.map((column) => row[column]));

  await writeFile(`${DATA}prices.csv`, toCsv(COLUMNS, rows));
}

if (import.meta.main) {
  await main();
}
