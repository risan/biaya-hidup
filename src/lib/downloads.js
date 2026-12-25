import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { toCsv } from './csv.js';
import { cities, DATA_DIR, dates, foods, foodSeries } from './data.js';

const csvs = new Map();

// One row for each day, one column for each city, with the prices as the source has them.
export function foodCsv(id) {
  if (!csvs.has(id)) {
    const { original, official, national } = foodSeries(id);
    const known = cities.filter(({ code }) => original.get(code).some((price) => price !== null));
    const rows = dates
      .map((date, index) => [
        date,
        national[index] === null ? null : Math.round(national[index]),
        official[index],
        ...known.map(({ code }) => original.get(code)[index]),
      ])
      .filter((row) => row.slice(3).some((price) => price !== null));

    csvs.set(id, toCsv(['date', 'average', 'official', ...known.map(({ code }) => code)], rows));
  }

  return csvs.get(id);
}

let zip = null;

export function buildZip() {
  const file = (name) => readFileSync(path.join(DATA_DIR, name));

  zip ??= zipSync(
    {
      ...Object.fromEntries(foods.map(({ id }) => [`pangan/${id}.csv`, strToU8(foodCsv(id))])),
      'pangan/cities.csv': file('cities.csv'),
      'pangan/foods.csv': file('foods.csv'),
      'pangan/README.md': readFileSync('README.md'),
    },
    { level: 6 },
  );

  return zip;
}
