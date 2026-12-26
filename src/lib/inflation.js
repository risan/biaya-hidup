// Inflation from Statistics Indonesia (BPS): in the country, in the provinces, and in 150 cities and regencies.
import { regencies } from './data.js';
import { linked, yearlyFromMonthly } from './inflation-math.js';
import { load } from './survey.js';

export const COUNTRY = '00';
// BPS has one number for the five cities of Jakarta together.
const JAKARTA = '31';
const CENTRAL_JAKARTA = '31.71';

const read = (file) => load(`inflation/${file}`);
const monthlyRows = read('monthly');
const yearlyRows = new Map(read('yearly').map((row) => [row.date, row]));
const numberOf = (row, code) => (row?.[code] ? Number(row[code]) : null);
const rounded = (value) => (value === null ? null : Number(value.toFixed(2)));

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

// Each month of one place. The changes in a year are those of BPS since 2024 and in each December, and calculated for
// the other months.
export function inflationSeries(code) {
  if (!seriesByCode.has(code)) {
    const monthly = monthlyRows.map((row) => numberOf(row, code));
    const yearly = yearlyFromMonthly(monthly).map(
      (change, index) => numberOf(yearlyRows.get(months[index]), code) ?? rounded(change),
    );

    seriesByCode.set(code, { monthly, yearly });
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

// How many times more expensive life is now than in January of each year.
export function costSinceJanuary() {
  const { monthly } = inflationSeries(COUNTRY);

  return Object.fromEntries(
    months.flatMap((date, index) =>
      date.endsWith('-01') && index < months.length - 1
        ? [[date.slice(0, 4), Number((1 + linked(monthly.slice(index + 1)) / 100).toFixed(4))]]
        : [],
    ),
  );
}
