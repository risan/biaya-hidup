// The rent of a house in 150 cities and regencies, from the consumer prices of Statistics Indonesia (BPS).
import { inflationPlaceOf, inflationPlaces } from './inflation.js';
import { median } from './living-wage-steps.js';
import { load } from './survey.js';

const rows = load('rent/prices');

export const rentYear = Number(rows.at(-1).year);
export const rentBook = rows.at(-1).url;
// A contract is for a year or more, and the other one has no end. Both are in rupiah per month.
export const RENT_KINDS = ['kontrak', 'sewa'];

const rowOf = Object.fromEntries(
  RENT_KINDS.map((kind) => [kind, rows.find((row) => row.kind === kind && Number(row.year) === rentYear)]),
);
const readRent = (code) => Object.fromEntries(RENT_KINDS.map((kind) => [kind, Number(rowOf[kind][code])]));

export const rentPlaces = inflationPlaces.map((place) => ({ ...place, rent: readRent(place.code) }));

// Half of the places have a higher rent.
export const rentMiddle = Object.fromEntries(
  RENT_KINDS.map((kind) => [kind, Math.round(median(rentPlaces.map(({ rent }) => rent[kind])))]),
);

// The rent of a city or regency, or null where BPS does not ask for prices. Jakarta has one for all its cities.
export function rentOf(region) {
  const place = inflationPlaceOf(region);

  return place ? readRent(place.code) : null;
}
