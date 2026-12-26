// The fuel prices of Pertamina: one for each province, and other ones in Batam and Sabang, which have a free trade zone.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { provinces, regencies } from './data.js';
import { fuelPrice, isUnseen } from './fuel-prices.js';
import { DATA_DIR, load } from './survey.js';

const nameOf = (code) =>
  provinces.find((province) => province.code === code)?.name ??
  regencies.find((regency) => regency.code === code).region;

export const fuelRegions = load('fuel/regions').map(({ code }) => ({ code, name: nameOf(code) }));

export const fuels = load('fuel/fuels').map(({ id, name }) => ({ id, name, rows: load(`fuel/prices/${id}`) }));

// The date of the newest price list, which can be later than the last change of a price.
export const { date: fuelDate, seen: fuelSeen } = JSON.parse(
  readFileSync(path.join(DATA_DIR, 'fuel/list.json'), 'utf8'),
);
// When the container at home has stopped, nobody knows the prices of today.
export const isFuelOld = isUnseen(fuelSeen, new Date().toISOString().slice(0, 10));

// The code of the region whose prices count in a city or regency.
export const fuelRegionOf = ({ code, provinceCode }) =>
  fuelRegions.some((region) => region.code === code) ? code : provinceCode;

// From the lowest price to the highest: { price, names }.
export const priceGroups = ({ rows }) =>
  [...Map.groupBy(fuelRegions, ({ code }) => fuelPrice(rows, code))]
    .filter(([price]) => price !== null)
    .map(([price, members]) => ({ price, names: members.map(({ name }) => name) }))
    .sort((a, b) => a.price - b.price);
