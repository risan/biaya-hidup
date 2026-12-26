// Daily prices of some foods in Sayurbox, an online shop, for a comparison with the survey in Jakarta.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';

const DATA = new URL('../data/shop/', import.meta.url).pathname;
const COLUMNS = ['date', 'food', 'sku', 'amount', 'price'];
const PAUSE = 3000;

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// The page has its data as JSON in a script. Returns null when the product is out of stock.
export function readPrice(html, sku) {
  const json = html.match(/window\.WWW_GRAPHQL_STATE\s*=\s*(\{.*\})/)?.[1];

  if (!json) {
    throw new Error('No product data on the page');
  }

  const state = JSON.parse(json);
  const [, lat, lng] =
    Object.keys(state.ROOT_QUERY)
      .join()
      .match(/deliveryConfig\(\{"lat":"([-\d.]+)","lng":"([-\d.]+)"/) ?? [];

  // Prices depend on the place of delivery. A visitor without an address gets one in Jakarta.
  if (!(lat > -6.4 && lat < -6.05 && lng > 106.65 && lng < 107)) {
    throw new Error(`The delivery is not in Jakarta: ${lat}, ${lng}`);
  }

  const variant = Object.values(state).find(({ skuCode }) => skuCode === sku);

  if (!(variant?.price > 0)) {
    throw new Error('No price');
  }

  return variant.stockAvailable > 0 ? variant.price : null;
}

async function download(slug) {
  const response = await fetch(`https://www.sayurbox.com/product/${slug}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; price-research)' },
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.text();
}

async function main() {
  const date = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const products = parseCsv(await readFile(`${DATA}products.csv`, 'utf8'));
  const saved = parseCsv(await readFile(`${DATA}prices.csv`, 'utf8'));
  const found = [];

  for (const { food, sku, slug, amount } of products) {
    try {
      const price = readPrice(await download(slug), sku);

      if (price) {
        found.push({ date, food, sku, amount, price });
      }

      console.log(`${food}: ${price ?? 'out of stock'}`);
    } catch (error) {
      // The other prices of the day are still saved, but the run fails, so that GitHub sends a message.
      console.error(`${food}: ${error.message}`);
      process.exitCode = 1;
    }

    await wait(PAUSE);
  }

  const isReplaced = (row) => found.some(({ food }) => row.date === date && row.food === food);
  const rows = [...saved.filter((row) => !isReplaced(row)), ...found];

  await writeFile(
    `${DATA}prices.csv`,
    toCsv(
      COLUMNS,
      rows.map((row) => COLUMNS.map((column) => row[column])),
    ),
  );
}

if (import.meta.main) {
  await main();
}
