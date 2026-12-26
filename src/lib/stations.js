// The fuel prices of Pertamina, Shell, BP and Vivo next to each other, in and around Jakarta.
import { fuelPrice } from './fuel-prices.js';
import { fuels, fuelSeen } from './fuel.js';
import { BRANDS, KINDS } from './station-names.js';
import { load } from './survey.js';

const JAKARTA = '31';
const PERTAMINA = {
  ron92: ['pertamax'],
  ron95: ['pertamax-green-95'],
  ron98: ['pertamax-turbo'],
  diesel: ['dexlite', 'pertamina-dex'],
};

const newest = Map.groupBy(load('fuel/stations'), ({ brand }) => brand);

function pertaminaPrices(kind) {
  return PERTAMINA[kind]
    .map((id) => fuels.find((fuel) => fuel.id === id))
    .map(({ name, rows }) => ({ name, price: fuelPrice(rows, JAKARTA) }))
    .filter(({ price }) => price !== null);
}

// `prices` has for each kind of fuel the names and prices in the last list of the company. Empty: not in that list.
export const stations = [
  {
    name: 'Pertamina',
    seen: fuelSeen,
    url: 'https://mypertamina.id/about/product-price',
    prices: Object.fromEntries(KINDS.map((kind) => [kind, pertaminaPrices(kind)])),
  },
  ...Object.entries(BRANDS).map(([brand, { name, products }]) => {
    const row = newest.get(brand).at(-1);

    return {
      name,
      seen: row.seen.slice(0, 10),
      url: row.url,
      prices: Object.fromEntries(
        KINDS.map((kind) => [kind, row[kind] ? [{ name: products[kind], price: Number(row[kind]) }] : []]),
      ),
    };
  }),
];
