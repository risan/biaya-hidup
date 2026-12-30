import { readFileSync } from 'node:fs';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { toCsv } from './csv.js';
import { bank, provinces, regencies } from './data.js';
import { COUNTRY, groups, inflationPlaces } from './inflation.js';
import { dietFoods, livingMonth, livingWageOf } from './living-wage.js';
import { ministry, places } from './ministry.js';
import { DATA_DIR } from './survey.js';
import { cityWage, decisions, fileOf, isUnknown } from './wages.js';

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

function buildZip(name, filesOf) {
  if (!zips.has(name)) {
    const files = Object.entries({ ...filesOf(), 'README.md': readFileSync('README.md') });

    zips.set(
      name,
      zipSync(
        Object.fromEntries(
          files.map(([file, content]) => [`${name}/${file}`, typeof content === 'string' ? strToU8(content) : content]),
        ),
        { level: 6 },
      ),
    );
  }

  return zips.get(name);
}

const dataFile = (file) => readFileSync(path.join(DATA_DIR, file));
const foodCsvs = (survey) => Object.fromEntries(survey.foods.map(({ id }) => [`${id}.csv`, foodCsv(survey, id)]));

export const bankZip = () =>
  buildZip('pangan', () => ({
    ...foodCsvs(bank),
    'cities.csv': dataFile('cities.csv'),
    'foods.csv': dataFile('foods.csv'),
  }));
export const ministryZip = () =>
  buildZip('pangan-kemendag', () => ({
    ...foodCsvs(ministry),
    'regencies.csv': dataFile('regencies.csv'),
    'foods.csv': dataFile('sp2kp/foods.csv'),
  }));

// One row for each month and one column for each place, exactly as BPS has the numbers.
export const INFLATION_FILES = [
  { id: 'bulanan', source: 'monthly' },
  { id: 'tahunan', source: 'yearly' },
  ...groups.map((group) => ({ ...group, source: `groups/${group.id}` })),
];
export const inflationCsv = (id) =>
  dataFile(`inflation/${INFLATION_FILES.find((file) => file.id === id).source}.csv`).toString();

// One row for each year and one column for each province, exactly as the ministry has the numbers.
export const wageCsv = () => dataFile('wages/provinces.csv').toString();
export const costCsv = () => dataFile('wages/khl.csv').toString();

// One row for each place. `own_prices` is the number of foods with a price of the place itself.
export const livingWageCsv = () =>
  toCsv(
    ['month', 'code', 'name', 'province', 'family_need', 'own_prices', ...dietFoods.map(({ id }) => id)],
    places.map(({ code, region, province }) => {
      const { total, own, prices } = livingWageOf(code);

      return [livingMonth, code, region, province, total, own.filter(Boolean).length, ...prices];
    }),
  );

// One row for each year and kind, and one column for each place, as BPS has the numbers.
export const rentCsv = () => dataFile('rent/prices.csv').toString();
export const schoolCsv = () => dataFile('school/prices.csv').toString();
export const transportCsv = () => dataFile('transport/prices.csv').toString();
// One row for each place that a water company serves.
export const waterCsv = () => dataFile('water/prices.csv').toString();

// One row for each year and place, with the decision that has the number. No wage: the place has none of its own. A place
// that the decision does not name has no row. News has no number: a reader could not find it on the linked page.
export function cityWageCsv() {
  const rows = decisions.flatMap((decision) =>
    regencies
      .filter(({ code, provinceCode }) => provinceCode === decision.province && !isUnknown(code, decision))
      .map(({ code, region, province }) => {
        const { number, url, isNews, paper } = fileOf(code, decision);

        return [decision.year, code, region, province, cityWage(code, decision), isNews || paper ? null : number, url];
      }),
  );

  return toCsv(
    ['year', 'code', 'name', 'province', 'wage', 'decision', 'url'],
    rows.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])),
  );
}

// One row for each time that a price changed, and one column for each region, as Pertamina has the numbers.
export const fuelCsv = (id) => dataFile(`fuel/prices/${id}.csv`).toString();
export const stationsCsv = () => dataFile('fuel/stations.csv').toString();
export const lpgCsv = () => dataFile('lpg/prices.csv').toString();
export const electricityCsv = () => dataFile('electricity/household.csv').toString();

// One column for each region and one row for each year, or half a year for the wages. All as BPS has the numbers, but one:
// see scrapers/income.js. The last file is from the World Bank, with a column for each of its lines.
export const INCOME_FILES = {
  upah: 'wages',
  pengeluaran: 'spending',
  makanan: 'spending-food',
  'garis-kemiskinan': 'poverty-line',
  'penduduk-miskin': 'poor-share',
  pengangguran: 'unemployment',
  ipm: 'hdi',
  'bank-dunia': 'world-bank',
};
export const incomeCsv = (id) => dataFile(`income/${INCOME_FILES[id]}.csv`).toString();

export const inflationZip = () =>
  buildZip('inflasi', () => ({
    ...Object.fromEntries(INFLATION_FILES.map(({ id }) => [`${id}.csv`, inflationCsv(id)])),
    'places.csv': toCsv(
      ['code', 'name'],
      // Jakarta has the code of its province at BPS.
      [[COUNTRY, 'Indonesia'], ...provinces, ...inflationPlaces.filter(({ code }) => code.includes('.'))].map((place) =>
        Array.isArray(place) ? place : [place.code, place.name],
      ),
    ),
  }));
