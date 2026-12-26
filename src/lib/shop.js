import { dates, foods, foodSeries, load } from './data.js';

// Jakarta Pusat, the only city that the survey has in Jakarta.
const JAKARTA = '31.71';

const products = load('shop/products');
const prices = load('shop/prices');

const shopDates = prices.map(({ date }) => date).sort();
export const START_DATE = shopDates[0];
export const SHOP_DATE = shopDates.at(-1);

const isReported = (index) => foods.some(({ id }) => foodSeries(id).raw.get(JAKARTA)[index] !== null);
// The newest survey in Jakarta that is not newer than the prices of the shop.
const surveyIndex = dates.findLastIndex((date, index) => date <= SHOP_DATE && isReported(index));
export const SURVEY_DATE = dates[surveyIndex];

export const comparison = products.map(({ food: id, sku, slug, name, unit }) => {
  const saved = prices.find((row) => row.date === SHOP_DATE && row.food === id && row.sku === sku);
  const survey = foodSeries(id).filled.get(JAKARTA)[surveyIndex];
  // Per kg, or per litre for cooking oil.
  const shop = saved ? Number(saved.price) / Number(saved.amount) : null;

  return {
    food: foods.find((food) => food.id === id),
    product: { name, unit, url: `https://www.sayurbox.com/product/${slug}` },
    packPrice: saved ? Number(saved.price) : null,
    survey,
    shop,
    difference: survey && shop ? shop / survey - 1 : null,
  };
});

export function middle(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}
