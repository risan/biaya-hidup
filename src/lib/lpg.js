// The prices of Bright Gas (LPG) at the agents of Pertamina: one for each province with a filling station, and another one
// in Batam.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fuelRegions } from './fuel.js';
import { isUnseen } from './fuel-prices.js';
import { DATA_DIR, load } from './survey.js';

const [small, large] = load('lpg/prices').slice(-2);
const codes = load('lpg/regions').map(({ code }) => code);

export const lpgDate = small.from;
export const lpgSeen = readFileSync(path.join(DATA_DIR, 'lpg/source/checked.txt'), 'utf8').trim();
// When the container at home has stopped, nobody knows the prices of today.
export const isLpgOld = isUnseen(lpgSeen, new Date().toISOString().slice(0, 10));

const priceIn = (code) => (small[code] ? { small: Number(small[code]), large: Number(large[code]) } : null);

// Null in a province without a filling station.
export const lpgPrice = ({ code, provinceCode }) => priceIn(codes.includes(code) ? code : provinceCode);

const nameOf = (code) => fuelRegions.find((region) => region.code === code).name;

// From the lowest price to the highest: { small, large, names }.
export const lpgGroups = [...Map.groupBy(codes.filter(priceIn), (code) => Object.values(priceIn(code)).join())]
  .map(([, members]) => ({ ...priceIn(members[0]), names: members.map(nameOf) }))
  .sort((a, b) => a.small - b.small);
export const withoutLpg = codes.filter((code) => !priceIn(code)).map(nameOf);
