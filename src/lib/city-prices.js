// Prices of cities and regencies that come once a year: rent, school fees and fares from two books of Statistics Indonesia
// (BPS), and water from the books of the Ministry of Public Works.
import { inflationPlaceOf, inflationPlaces } from './inflation.js';
import { median } from './living-wage-steps.js';
import { places } from './ministry.js';
import { load } from './survey.js';

// Further from the middle than this many times, BPS probably asked a very different school.
const UNUSUAL = 5;

const middleOf = (items, kind) =>
  Math.round(median(items.map(({ values }) => values[kind]).filter((value) => value !== null)));

// `kinds` are the rows of a year. Each place has `values`: the rupiah of each kind, or null. Half of the places have more
// than the `middle`.
function readBook(folder, kinds) {
  const rows = load(`${folder}/prices`);
  const { year, url } = rows.at(-1);
  const newest = kinds.map((kind) => rows.find((row) => row.kind === kind && row.year === year));
  const withPrices = inflationPlaces
    .map((place) => ({
      ...place,
      values: Object.fromEntries(kinds.map((kind, index) => [kind, Number(newest[index][place.code]) || null])),
    }))
    .filter(({ values }) => Object.values(values).some((value) => value !== null));

  return {
    year: Number(year),
    url,
    places: withPrices,
    middle: Object.fromEntries(kinds.map((kind) => [kind, middleOf(withPrices, kind)])),
    // The prices of a city or regency, or undefined where BPS has none. Jakarta has one price for all its cities.
    valuesOf: (region) => withPrices.find(({ code }) => code === inflationPlaceOf(region)?.code)?.values,
  };
}

// A contract is for a year or more, and the other one has no end. Both are in rupiah per month.
export const rent = readBook('rent', ['kontrak', 'sewa']);
export const school = readBook('school', ['tk', 'sd', 'smp', 'sma', 'kuliah']);
export const transport = readBook('transport', ['angkutan']);

export const isUnusual = (value, middle) => value !== null && (value > middle * UNUSUAL || value < middle / UNUSUAL);
// The kinds of school with a fee that is far from those of other cities.
export const unusualFees = (fees) => Object.keys(fees).filter((kind) => isUnusual(fees[kind], school.middle[kind]));

const waterRows = load('water/prices');
const waterByCode = new Map(waterRows.map((row) => [row.code, row]));

// The income of the water company divided by the water that it sold, in rupiah per cubic metre.
export const waterOf = ({ code }) => Number(waterByCode.get(code)?.price) || null;
export const waterCompanyOf = ({ code }) => waterByCode.get(code)?.company;
export const waterYear = Number(waterRows[0].year);
export const waterPlaces = places
  .filter(({ code }) => waterByCode.has(code))
  .map((place) => ({ ...place, page: place.slug, values: { air: waterOf(place) } }));
export const waterMiddle = { air: middleOf(waterPlaces, 'air') };
