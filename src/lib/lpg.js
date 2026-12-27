// The prices of Bright Gas (LPG) at the agents of Pertamina: one for each province with a filling station, and another one
// in Batam.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fuelRegions } from './fuel.js';
import { isUnseen } from './fuel-prices.js';
import { DATA_DIR, load } from './survey.js';

// The date of the newest price list, which can be later than the last change of a price.
export const { date: lpgDate, seen: lpgSeen } = JSON.parse(readFileSync(path.join(DATA_DIR, 'lpg/list.json'), 'utf8'));
// When the container at home has stopped, nobody knows the prices of today.
export const isLpgOld = isUnseen(lpgSeen, new Date().toISOString().slice(0, 10));

const [smallPrices, largePrices] = load('lpg/prices').slice(-2);
// In some provinces, the price list names the city that its price is for.
const regions = load('lpg/regions').map(({ code, city }) => {
  const { name } = fuelRegions.find((region) => region.code === code);

  return {
    code,
    city,
    name: city ? `${name} (${city})` : name,
    small: Number(smallPrices[code]) || null,
    large: Number(largePrices[code]) || null,
  };
});

// The region whose price counts in a city or regency.
export const lpgRegionOf = ({ code, provinceCode }) =>
  regions.find((region) => region.code === code) ?? regions.find((region) => region.code === provinceCode);

// Whether that price is for the place itself, and not only for another city of its province.
export function hasOwnLpg(place) {
  const { city } = lpgRegionOf(place);

  return !city || city === place.name;
}

// From the lowest price to the highest: { small, large, names }.
export const groupPrices = (items) =>
  [...Map.groupBy(items, ({ small, large }) => `${small} ${large}`).values()]
    .map((members) => ({ ...members[0], names: members.map(({ name }) => name) }))
    .sort((a, b) => a.small - b.small || a.large - b.large);
export const lpgGroups = groupPrices(regions.filter(({ small }) => small));
export const withoutLpg = regions.filter(({ small }) => !small).map(({ name }) => name);
