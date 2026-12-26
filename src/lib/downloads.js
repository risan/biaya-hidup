import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { toCsv } from './csv.js';
import { bank } from './data.js';
import { ministry } from './ministry.js';
import { DATA_DIR } from './survey.js';

const csvs = new Map();

// One row for each day, one column for each city, with the prices as the source has them.
export function foodCsv(survey, id) {
  const key = `${survey === bank ? 'bank' : 'ministry'}/${id}`;

  if (!csvs.has(key)) {
    const { original, official, national } = survey.foodSeries(id);
    const known = survey.regions.filter(({ code }) => original.get(code).some((price) => price !== null));
    // Only Bank Indonesia sends its average with the prices.
    const officialOf = (values) => (survey === bank ? values : []);
    const rows = survey.dates
      .map((date, index) => ({ date, index, prices: known.map(({ code }) => original.get(code)[index]) }))
      .filter(({ prices }) => prices.some((price) => price !== null))
      .map(({ date, index, prices }) => [
        date,
        national[index] === null ? null : Math.round(national[index]),
        ...officialOf([official[index]]),
        ...prices,
      ]);

    csvs.set(key, toCsv(['date', 'average', ...officialOf(['official']), ...known.map(({ code }) => code)], rows));
  }

  return csvs.get(key);
}

const zips = new Map();

function buildZip(name, survey, files) {
  if (!zips.has(name)) {
    const entries = [
      ...survey.foods.map(({ id }) => [`${id}.csv`, strToU8(foodCsv(survey, id))]),
      ...Object.entries(files).map(([file, source]) => [file, readFileSync(path.join(DATA_DIR, source))]),
      ['README.md', readFileSync('README.md')],
    ];

    zips.set(
      name,
      zipSync(Object.fromEntries(entries.map(([file, content]) => [`${name}/${file}`, content])), { level: 6 }),
    );
  }

  return zips.get(name);
}

export const bankZip = () => buildZip('pangan', bank, { 'cities.csv': 'cities.csv', 'foods.csv': 'foods.csv' });
export const ministryZip = () =>
  buildZip('pangan-kemendag', ministry, { 'regencies.csv': 'regencies.csv', 'foods.csv': 'sp2kp/foods.csv' });
