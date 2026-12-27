// Which numbers of two cities can be compared, and what the page says about them. Runs both at build time and in the
// browser, so it must not import Node modules.
import { formatShare } from './format.js';
import { changeOf } from './prices.js';

// With a larger part of the cost of the food from prices of the province, two cities are not compared.
export const LARGEST_FILLED = 0.2;
// A smaller difference is 0% in the text.
const SMALLEST = 0.005;

// The part of the cost that comes from prices of the province, in whole percents as the page shows it. `costs` has the cost of
// each food, and `own` whether its price is one of the city.
export function filledShare(costs, own) {
  const total = costs.reduce((sum, cost) => sum + cost, 0);
  const filled = costs.reduce((sum, cost, index) => sum + (own[index] ? 0 : cost), 0);

  return Math.round((filled / total) * 100) / 100;
}

// What must be true for both cities together, by the `scope` of a row.
const COMPARABLE = {
  // The number of one province says nothing about two of its cities.
  province: (one, other) => one.province !== other.province,
  // Neither do the minimum wages of two years.
  minimum: (one, other) => one.minimum.isSure && other.minimum.isSure && one.minimum.year === other.minimum.year,
  food: (one, other) => one.hasFood && other.hasFood,
  // Pertamina can have a price for only one city of a province.
  lpg: (one, other) => one.hasLpg && other.hasLpg,
};

// How much higher the number of the second city is, or null.
export const differenceOf = ({ scope, hasDifference }, [one, other], [from, to]) =>
  hasDifference && (COMPARABLE[scope]?.(one, other) ?? true) ? changeOf(to, from) : null;

// `texts` has a sentence for `more`, `less` and `same`, and for a difference that is not known: `unsure`.
export function differenceText({ more, less, same, unsure = '' }, difference, locale) {
  if (difference === null) {
    return unsure;
  }

  if (Math.abs(difference) < SMALLEST) {
    return same;
  }

  return (difference > 0 ? more : less).replace('{share}', formatShare(Math.abs(difference), locale));
}
