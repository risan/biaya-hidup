// Our own estimate of what a family needs in each city and regency, from the food prices of the Ministry of Trade.
import { livingWage, median } from './living-wage-steps.js';
import { ministry, places } from './ministry.js';
import { load } from './survey.js';

// The number of the unions, one for all of Indonesia: 1,983.34 dollars with the same buying power in each country.
export const UNION_WAGE = { year: 2027, rupiah: 10_047_543, url: 'https://asia.floorwage.org/living-wage/' };
// A price that is this many times higher or lower than the middle one of the province is a mistake, or another unit.
const LARGEST_DIFFERENCE = 3;

export const dietFoods = load('living-wage/foods').map((row) => ({
  id: row.id,
  name: row.name,
  nameEn: row.name_en,
  kcal: Number(row.kcal),
  energy: Number(row.energy),
  edible: Number(row.edible),
  unitKg: Number(row.unit_kg),
}));

const rows = load('living-wage/prices');

export const livingMonth = rows.at(-1).month;

const monthRows = new Map(rows.filter(({ month }) => month === livingMonth).map((row) => [row.food, row]));

// The middle price of the month in a city or regency, or null.
function monthPrice(id, code) {
  if (monthRows.has(id)) {
    return Number(monthRows.get(id)[code]) || null;
  }

  const prices = ministry
    .foodSeries(id)
    .raw.get(code)
    .filter((price, index) => price !== null && ministry.dates[index].startsWith(livingMonth));

  return prices.length ? Math.round(median(prices)) : null;
}

const pricesOf = (id) => places.map(({ code, provinceCode }) => ({ code, provinceCode, price: monthPrice(id, code) }));

// `items` has { code, provinceCode, price } for each place. Without a price, or with a strange one, a place gets the
// middle price of its province: code -> { price, isOwn }.
export function fillPrices(items) {
  const known = items.filter(({ price }) => price !== null);
  const country = median(known.map(({ price }) => price));
  const byProvince = new Map(
    [...Map.groupBy(known, ({ provinceCode }) => provinceCode)].map(([province, members]) => [
      province,
      median(members.map(({ price }) => price)),
    ]),
  );

  return new Map(
    items.map(({ code, provinceCode, price }) => {
      const middle = byProvince.get(provinceCode) ?? country;
      const isOwn = price !== null && price <= middle * LARGEST_DIFFERENCE && price >= middle / LARGEST_DIFFERENCE;

      return [code, { price: isOwn ? price : Math.round(middle), isOwn }];
    }),
  );
}

const filled = dietFoods.map(({ id }) => fillPrices(pricesOf(id)));

const readPlace = (code) => {
  const prices = filled.map((byCode) => byCode.get(code));
  const values = prices.map(({ price }) => price);

  return { code, prices: values, own: prices.map(({ isOwn }) => isOwn), total: livingWage(dietFoods, values).total };
};

const byCode = new Map(places.map(({ code }) => [code, readPlace(code)]));

export const livingWageOf = (code) => byCode.get(code);

// The middle price of all places. A place counts once, also when it is large.
const countryPrices = filled.map((prices) => Math.round(median([...prices.values()].map(({ price }) => price))));

export const livingCountry = {
  code: '',
  prices: countryPrices,
  own: countryPrices.map(() => true),
  total: livingWage(dietFoods, countryPrices).total,
};
