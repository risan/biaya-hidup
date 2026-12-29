// The prices of one survey: its days, and the series of each food in each city or regency.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseCsv } from './csv.js';
import { changeOf, fillForward, indexBefore, linkedAverage, PERIODS, withoutMistakes } from './prices.js';

export const DATA_DIR = path.resolve('data');
// The column of the official average.
const OFFICIAL = 'official';

export const load = (name) => parseCsv(readFileSync(path.join(DATA_DIR, `${name}.csv`), 'utf8'));

// Rounded here, so that the pages and the JSON files show the same numbers.
const rounded = (value, digits) => (value === null ? null : Number(value.toFixed(digits)));

// `folder` has one folder for each food. The average is by the province that `provinceOf` gives for a region.
export function createSurvey({ folder, foods, regions, provinceOf }) {
  const readRows = (id) =>
    readdirSync(path.join(DATA_DIR, folder, id))
      .sort()
      .flatMap((file) => load(`${folder}/${id}/${file.slice(0, -4)}`));
  const rowsByFood = new Map(foods.map(({ id }) => [id, readRows(id)]));
  // Every survey day, from the oldest to the newest.
  const dates = [...new Set([...rowsByFood.values()].flatMap((rows) => rows.map(({ date }) => date)))].sort();

  function readFood(id) {
    const byDate = new Map(rowsByFood.get(id).map((row) => [row.date, row]));
    const rows = dates.map((date) => byDate.get(date));
    const column = (name) => rows.map((row) => Number(row?.[name]) || null);
    const original = new Map(regions.map(({ code }) => [code, column(code)]));
    const raw = new Map([...original].map(([code, prices]) => [code, withoutMistakes(prices)]));
    const filled = new Map([...raw].map(([code, prices]) => [code, fillForward(prices, dates)]));

    return {
      original,
      raw,
      filled,
      official: column(OFFICIAL),
      national: linkedAverage([...filled.values()], regions.map(provinceOf)).map((price) => rounded(price, 2)),
    };
  }

  const seriesByFood = new Map(foods.map(({ id }) => [id, readFood(id)]));
  const foodSeries = (id) => seriesByFood.get(id);
  const before = Object.fromEntries(Object.keys(PERIODS).map((period) => [period, indexBefore(dates, period)]));

  return {
    foods,
    regions,
    dates,
    date: dates.at(-1),
    foodSeries,
    // The last price of a series, and its change over each period.
    summarize: (prices) => ({
      price: prices.at(-1),
      changes: Object.fromEntries(
        Object.entries(before).map(([period, index]) => [
          period,
          rounded(changeOf(prices.at(-1), prices[index] ?? null), 6),
        ]),
      ),
    }),
    lastDate: (prices) => dates[prices.findLastIndex((price) => price !== null)] ?? null,
    // The first day of the last price. Some regions send the same price for months.
    sameSince(prices) {
      const last = prices.findLast((price) => price !== null);
      const other = prices.findLastIndex((price) => price !== null && price !== last);

      return dates[prices.findIndex((price, index) => index > other && price !== null)] ?? null;
    },
    // The regions that reported something on the last day.
    reportingCount: regions.filter(({ code }) => foods.some(({ id }) => foodSeries(id).raw.get(code).at(-1) !== null))
      .length,
  };
}
