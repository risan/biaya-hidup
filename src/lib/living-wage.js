// Our own estimate of what a family needs in each city and regency, from the food prices of the Ministry of Trade.
import { fillPrices, livingWage, median } from './living-wage-steps.js';
import { places } from './ministry.js';
import { load } from './survey.js';

// The number of the unions, one for all of Indonesia: 1,983.34 dollars with the same buying power in each country.
export const UNION_WAGE = { year: 2027, rupiah: 10_047_543, url: 'https://asia.floorwage.org/living-wage/' };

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
const filled = dietFoods.map(({ id }) =>
  fillPrices(
    places.map(({ code, provinceCode }) => ({ code, provinceCode, price: Number(monthRows.get(id)[code]) || null })),
  ),
);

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
