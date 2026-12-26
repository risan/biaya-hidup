import { dates, foods, foodSeries } from './data.js';
import { load } from './survey.js';

// Jakarta Pusat, the only city that the survey has in Jakarta.
const JAKARTA = '31.71';

const products = load('shop/products');
const prices = load('shop/prices');

const rowOf = (rows, date, { food, sku }) =>
  rows.find((row) => row.date === date && row.food === food && row.sku === sku);

// The newest day with every product, so that a failed download does not look like an empty shelf.
export const completeDay = (items, rows) =>
  [...new Set(rows.map(({ date }) => date))].sort().findLast((date) => items.every((item) => rowOf(rows, date, item)));

export const START_DATE = prices.map(({ date }) => date).sort()[0];
// Undefined after a change of the products, until the next prices.
export const SHOP_DATE = completeDay(products, prices);

const isReported = (index) => foods.some(({ id }) => foodSeries(id).raw.get(JAKARTA)[index] !== null);
// The newest survey in Jakarta that is not newer than the prices of the shop.
const surveyIndex = dates.findLastIndex((date, index) => date <= SHOP_DATE && isReported(index));
export const SURVEY_DATE = dates[surveyIndex];

// `survey` is a price per kg, but for cooking oil the source does not say clearly if it is per kg or per litre.
export function compare({ unit }, { amount, price }, survey) {
  const shop = price ? Number(price) / Number(amount) : null;

  return { shop, difference: unit === 'kg' && survey && shop ? shop / survey - 1 : null };
}

export const comparison = (SHOP_DATE ? products : []).map((product) => {
  const row = rowOf(prices, SHOP_DATE, product);
  const survey = foodSeries(product.food).filled.get(JAKARTA)[surveyIndex];

  return {
    food: foods.find(({ id }) => id === product.food),
    product,
    packPrice: Number(row.price) || null,
    survey,
    ...compare(product, row, survey),
  };
});

export function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}
