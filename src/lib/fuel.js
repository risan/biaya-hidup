// The fuel prices of Pertamina: one for each province, and other ones in Batam and Sabang, which have a free trade zone.
import { provinces, regencies } from './data.js';
import { fuelPrice } from './fuel-prices.js';
import { load } from './survey.js';

const nameOf = (code) =>
  provinces.find((province) => province.code === code)?.name ??
  regencies.find((regency) => regency.code === code).region;

export const fuelRegions = load('fuel/regions').map(({ code }) => ({ code, name: nameOf(code) }));

export const fuels = load('fuel/fuels').map(({ id, name }) => ({ id, name, rows: load(`fuel/prices/${id}`) }));

// The start of the newest price list.
export const fuelDate = fuels
  .map(({ rows }) => rows.at(-1).from)
  .sort()
  .at(-1);

// The code of the region whose prices count in a city or regency.
export const fuelRegionOf = ({ code, provinceCode }) =>
  fuelRegions.some((region) => region.code === code) ? code : provinceCode;

// From the lowest price to the highest: { price, names }.
export const priceGroups = ({ rows }) =>
  [...Map.groupBy(fuelRegions, ({ code }) => fuelPrice(rows, code))]
    .filter(([price]) => price !== null)
    .map(([price, members]) => ({ price, names: members.map(({ name }) => name) }))
    .sort((a, b) => a.price - b.price);
