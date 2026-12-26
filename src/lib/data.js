import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseCsv } from './csv.js';
import { changeOf, fillForward, indexBefore, linkedAverage, PERIODS, withoutMistakes } from './prices.js';

export const DATA_DIR = path.resolve('data');
// The column of the official average.
const OFFICIAL = 'official';

export const load = (name) => parseCsv(readFileSync(path.join(DATA_DIR, `${name}.csv`), 'utf8'));

const slugOf = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '');

const provinceNames = new Map(load('provinces').map(({ code, name }) => [code, name]));

export const provinces = [...provinceNames].map(([code, name]) => ({ code, name }));

export const cities = load('cities').map((city) => ({
  code: city.code,
  slug: slugOf(city.name),
  name: city.name,
  region: city.region,
  provinceCode: city.province_code,
  province: provinceNames.get(city.province_code),
  // The source still has the 34 provinces from before 2022.
  sourceProvince: city.source_province,
  point: [Number(city.lng), Number(city.lat)],
}));

export const foods = load('foods').map((food) => ({
  id: food.id,
  name: food.name,
  nameEn: food.name_en,
  group: food.group,
}));

export const foodName = (food, locale) => (locale === 'en' ? food.nameEn : food.name);

export const GROUPS = [...new Set(foods.map(({ group }) => group))];

// Rounded here, so that the pages and the JSON files show the same numbers.
const rounded = (value, digits) => (value === null ? null : Number(value.toFixed(digits)));

const sourceProvinces = cities.map(({ sourceProvince }) => sourceProvince);

const readRows = (id) =>
  readdirSync(path.join(DATA_DIR, 'retail', id))
    .sort()
    .flatMap((file) => load(`retail/${id}/${file.slice(0, -4)}`));

const rowsByFood = new Map(foods.map(({ id }) => [id, readRows(id)]));

// Every survey day, from the oldest to the newest.
export const dates = [...new Set([...rowsByFood.values()].flatMap((rows) => rows.map(({ date }) => date)))].sort();
export const DATA_DATE = dates.at(-1);

function readFood(id) {
  const byDate = new Map(rowsByFood.get(id).map((row) => [row.date, row]));
  const column = (name) => dates.map((date) => Number(byDate.get(date)?.[name]) || null);
  const original = new Map(cities.map(({ code }) => [code, column(code)]));
  const raw = new Map([...original].map(([code, prices]) => [code, withoutMistakes(prices)]));
  const filled = new Map([...raw].map(([code, prices]) => [code, fillForward(prices, dates)]));

  return {
    original,
    raw,
    filled,
    official: column(OFFICIAL),
    national: linkedAverage([...filled.values()], sourceProvinces).map((price) => rounded(price, 2)),
  };
}

const seriesByFood = new Map(foods.map(({ id }) => [id, readFood(id)]));

export const foodSeries = (id) => seriesByFood.get(id);

const before = Object.fromEntries(Object.keys(PERIODS).map((period) => [period, indexBefore(dates, period)]));

// The last price of a series, and its change over each period.
export const summarize = (prices) => ({
  price: prices.at(-1),
  changes: Object.fromEntries(
    Object.entries(before).map(([period, index]) => [
      period,
      rounded(changeOf(prices.at(-1), prices[index] ?? null), 6),
    ]),
  ),
});

export const lastDate = (prices) => dates[prices.findLastIndex((price) => price !== null)] ?? null;

// The cities that reported something on the last day.
export const reportingCount = cities.filter(({ code }) =>
  foods.some(({ id }) => foodSeries(id).raw.get(code).at(-1) !== null),
).length;
