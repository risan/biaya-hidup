// How our living wage is made. The method is that of the Asia Floor Wage: enough food for a family is 45% of what it needs.
export const ADULT_KCAL = 3000;
// The healthy diet of the FAO, whose 11 foods have the kcal of `foods.csv`.
export const DIET_KCAL = 2330;
const CHILD_SHARE = 0.5;
// 2 adults, and 2 children who each count as half an adult.
export const FAMILY_ADULTS = 3;
export const FOOD_SHARE = 0.45;
export const MONTH_DAYS = 365 / 12;
const ROUNDING = 10_000;
// A price that is this many times higher or lower than the middle one of the province is a mistake, such as a zero too many.
// Real prices in the mountains of Papua are up to 5 times those of the country.
const LARGEST_DIFFERENCE = 5;
// With fewer prices, one mistake would decide what is normal in a province. Then the whole country decides.
const FEWEST_PRICES = 3;

export function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// How many grams of a food an adult buys for each day, with the parts that nobody eats, such as bones and skins.
export const gramsOf = ({ kcal, energy, edible }) =>
  Math.round((((kcal * ADULT_KCAL) / DIET_KCAL) * 100 * 100) / (energy * edible));

// `items` has { code, provinceCode, price } for each place. Without a price, or with a strange one, a place gets the
// middle one of the normal prices in its province: code -> { price, isOwn }.
export function fillPrices(items) {
  const pricesOf = (members) => members.map(({ price }) => price).filter((price) => price !== null);
  const country = median(pricesOf(items));
  const filled = new Map();

  for (const [province, members] of Map.groupBy(items, ({ provinceCode }) => provinceCode)) {
    const known = pricesOf(members);
    const middle = known.length < FEWEST_PRICES ? country : median(known);
    const isNormal = (price) =>
      price !== null && price <= middle * LARGEST_DIFFERENCE && price >= middle / LARGEST_DIFFERENCE;
    const normal = known.filter(isNormal);

    if (!normal.length) {
      throw new Error(`Province ${province} has no normal price`);
    }

    for (const { code, price } of members) {
      const isOwn = isNormal(price);

      filled.set(code, { price: isOwn ? price : Math.round(median(normal)), isOwn });
    }
  }

  return filled;
}

export const countAdults = (adults, children) => adults + children * CHILD_SHARE;

// What a family needs in a month, from the cost of the food of one adult for a day.
export function familyNeed(day, adults) {
  const food = Math.round(day * adults * MONTH_DAYS);

  return { food, total: Math.round(food / FOOD_SHARE / ROUNDING) * ROUNDING };
}

// `prices` has the price of each food per kg or litre, in the order of `foods`. Each step starts from whole grams and rupiah, so that a
// reader who repeats it finds the same numbers.
export function livingWage(foods, prices) {
  const costs = foods.map((food, index) => Math.round(((gramsOf(food) / 1000) * prices[index]) / food.unitKg));
  const day = costs.reduce((total, cost) => total + cost, 0);

  return { costs, day, ...familyNeed(day, FAMILY_ADULTS) };
}
