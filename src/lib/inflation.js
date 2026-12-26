// Inflation from Statistics Indonesia (BPS): in the country, in the provinces, and in 150 cities and regencies.
import { regencies } from './data.js';
import { load } from './survey.js';

export const COUNTRY = '00';
const MONTHS_IN_YEAR = 12;
// BPS has one number for the five cities of Jakarta together.
const JAKARTA = '31';
const CENTRAL_JAKARTA = '31.71';

const read = (file) => load(`inflation/${file}`);
const monthlyRows = read('monthly');
const yearlyRows = new Map(read('yearly').map((row) => [row.date, row]));
const numberOf = (row, code) => (row?.[code] ? Number(row[code]) : null);
// The change over all these changes together, in percent: [10, 10] is 21.
export const linked = (changes) => (changes.reduce((level, change) => level * (1 + change / 100), 1) - 1) * 100;

export const months = monthlyRows.map(({ date }) => date);
export const month = months.at(-1);

export const groups = read('groups').map(({ id, name, name_en: nameEn }) => ({ id, name, nameEn }));
const groupRows = new Map(groups.map(({ id }) => [id, read(`groups/${id}`).find(({ date }) => date === month)]));

const centralJakarta = regencies.find(({ code }) => code === CENTRAL_JAKARTA);
const known = new Set(read('places').flatMap(({ code, yearly_id: id }) => (id ? [code] : [])));

// The places with a number. `page` is the slug of the page about a city, and `slug` the name of the file.
export const inflationPlaces = [
  { ...centralJakarta, code: JAKARTA, name: 'Jakarta', slug: 'jakarta', page: centralJakarta.slug },
  ...regencies.filter(({ code }) => known.has(code)).map((region) => ({ ...region, page: region.slug })),
].sort((a, b) => a.code.localeCompare(b.code));

// The place of BPS that a city or regency belongs to, or undefined.
export const inflationPlaceOf = ({ code, provinceCode }) =>
  inflationPlaces.find((place) => place.code === (provinceCode === JAKARTA ? JAKARTA : code));

const seriesByCode = new Map();

// Each month of one place, in percent. Before 2024, BPS has the change in a year only for December. It cannot be
// calculated from the changes by month: after a new list of products, that is up to 12 points wrong.
export function inflationSeries(code) {
  if (!seriesByCode.has(code)) {
    seriesByCode.set(code, {
      monthly: monthlyRows.map((row) => numberOf(row, code)),
      yearly: months.map((date) => numberOf(yearlyRows.get(date), code)),
    });
  }

  return seriesByCode.get(code);
}

export const latestInflation = (code) => ({
  yearly: inflationSeries(code).yearly.at(-1),
  monthly: inflationSeries(code).monthly.at(-1),
  groups: Object.fromEntries(groups.map(({ id }) => [id, numberOf(groupRows.get(id), code)])),
});

// Without the months before the first number.
export function inflationHistory(code) {
  const { monthly, yearly } = inflationSeries(code);
  const first = monthly.findIndex((change) => change !== null);

  return { dates: months.slice(first), inflation: { yearly: yearly.slice(first), monthly: monthly.slice(first) } };
}

// How many times more expensive life is now than in January of each year: the other months of that year, and then the
// number of BPS for each whole year.
export function costSinceJanuary() {
  const { monthly, yearly } = inflationSeries(COUNTRY);
  const years = Object.entries(Object.groupBy(months.keys(), (index) => months[index].slice(0, 4)));
  const changesOf = (indexes) =>
    indexes.length === MONTHS_IN_YEAR ? [yearly[indexes.at(-1)]] : indexes.map((index) => monthly[index]);

  return Object.fromEntries(
    years
      .map(([year, indexes], position) => [
        year,
        [
          ...indexes.slice(1).map((index) => monthly[index]),
          ...years.slice(position + 1).flatMap(([, later]) => changesOf(later)),
        ],
      ])
      .filter(([, changes]) => changes.length)
      .map(([year, changes]) => [year, Number((1 + linked(changes) / 100).toFixed(4))]),
  );
}
