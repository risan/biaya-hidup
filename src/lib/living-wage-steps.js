// How our living wage is made. The method is that of the Asia Floor Wage: enough food for a family is 45% of what it needs.
export const ADULT_KCAL = 3000;
// The healthy diet of the FAO, whose 11 foods have the kcal of `foods.csv`.
export const DIET_KCAL = 2330;
// 2 adults, and 2 children who each count as half an adult.
export const FAMILY_ADULTS = 3;
export const FOOD_SHARE = 0.45;
export const MONTH_DAYS = 365 / 12;
const ROUNDING = 10_000;

export function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// How many grams of a food an adult buys for each day, with the parts that nobody eats, such as bones and skins.
export const gramsOf = ({ kcal, energy, edible }) =>
  ((((kcal * ADULT_KCAL) / DIET_KCAL) * 100) / energy) * (100 / edible);

// `prices` has the price of each food per kg or litre, in the order of `foods`.
export function livingWage(foods, prices) {
  const costs = foods.map((food, index) => ((gramsOf(food) / 1000) * prices[index]) / food.unitKg);
  const day = costs.reduce((total, cost) => total + cost, 0);
  const food = day * FAMILY_ADULTS * MONTH_DAYS;

  return { costs, day, food, total: Math.round(food / FOOD_SHARE / ROUNDING) * ROUNDING };
}
