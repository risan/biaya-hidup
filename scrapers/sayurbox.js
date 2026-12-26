// Daily prices of some foods in Sayurbox, an online shop, for a comparison with the survey in Jakarta.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';

const DATA = new URL('../data/', import.meta.url).pathname;
const COLUMNS = ['date', 'food', 'sku', 'amount', 'price'];
const PAUSE = 3000;
// The code of Jakarta Pusat in the survey.
const JAKARTA = '31.71';
// Prices depend on the place of delivery. A visitor without an address gets this place in Jakarta.
const DELIVERY = { lat: -6.303, lng: 106.891 };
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

  if (!(Math.abs(lat - DELIVERY.lat) < MAX_DEGREES && Math.abs(lng - DELIVERY.lng) < MAX_DEGREES)) {
    throw new Error(`The place of delivery has changed: ${lat}, ${lng}`);
  }

  const variant = Object.values(state).find(({ skuCode }) => skuCode === sku);

  if (!Number.isInteger(variant?.price) || variant.price <= 0 || !Number.isInteger(variant.stockAvailable)) {
    throw new Error('No price or no stock');
  }

  const name = `${variant.displayName} | ${variant.variantName}`.replace(/\s+/g, ' ').trim();

  // The name has the size of the pack, and the price per kg depends on it.
  if (name !== shopName) {
    throw new Error(`The product is now "${name}"`);
  }

  return variant.stockAvailable > 0 ? variant.price : null;
}

// The same limits as for the typing errors of the survey. The first price of a food is compared with the survey.
export function checkJump(row, saved, surveyPrice) {
  const last = saved.findLast(({ food, price }) => food === row.food && price);
  const usual = last ? last.price / last.amount : surveyPrice;
  const change = row.price / row.amount / usual;

  if (row.price !== null && !(change < 2.5 && change > 0.4)) {
    throw new Error(`The price jumped to ${row.price}`);
  }
}

// A price that is saved stays, so a second run on the same day only asks for what is missing.
export async function collect({ date, products, saved, getPage, getSurveyPrice }) {
  const isSaved = ({ food, sku }) =>
    saved.some((row) => row.date === date && row.food === food && row.sku === sku && row.price);
  const found = [];
  const errors = [];

  for (const product of products.filter((item) => !isSaved(item))) {
    const { food, sku, slug, amount } = product;

    try {
      const row = { date, food, sku, amount, price: readPrice(await getPage(slug), product) };

      checkJump(row, saved, await getSurveyPrice(food));
      found.push(row);
    } catch (error) {
      errors.push(`${food}: ${error.message}`);
    }
  }

  const isReplaced = (row) => found.some(({ food }) => row.date === date && row.food === food);

  return { rows: [...saved.filter((row) => !isReplaced(row)), ...found], found, errors };
}

async function getSurveyPrice(food) {
  // Two years, because a new year starts without prices.
  const files = (await readdir(`${DATA}retail/${food}`)).sort().slice(-2);
  const years = await Promise.all(files.map((file) => readFile(`${DATA}retail/${food}/${file}`, 'utf8')));

  return years.flatMap(parseCsv).findLast((row) => row[JAKARTA])?.[JAKARTA];
}

async function getPage(slug) {
  for (let attempt = 1; ; attempt += 1) {
    await wait(PAUSE);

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
    }
  }
}

async function main() {
  const date = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const products = parseCsv(await readFile(`${DATA}shop/products.csv`, 'utf8'));
  const saved = parseCsv(await readFile(`${DATA}shop/prices.csv`, 'utf8'));
  const { rows, found, errors } = await collect({ date, products, saved, getPage, getSurveyPrice });

  await writeFile(
    `${DATA}shop/prices.csv`,
    toCsv(
      COLUMNS,
      rows.map((row) => COLUMNS.map((column) => row[column])),
    ),
  );

  for (const { food, price } of found) {
    console.log(`${food}: ${price ?? 'out of stock'}`);
  }

  if (errors.length) {
    // The prices above are saved, but the run fails, so that GitHub sends a message.
    throw new Error(`Not collected:\n${errors.join('\n')}`);
  }
}

if (import.meta.main) {
  await main();
}
