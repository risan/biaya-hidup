// The minimum wage of a month: of each province (UMP), by year, from the Ministry of Manpower, and of cities and
// regencies (UMK), from the decisions of the governors.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { provinces, regencies } from './data.js';
import { ministry } from './ministry.js';
import { changeOf } from './prices.js';
import { DATA_DIR, load } from './survey.js';

// What a wage buys: a cheap and an expensive food, and two between them.
const BASKET = ['beras-medium', 'telur-ayam', 'minyakita', 'daging-sapi'];

// A new wage starts on 1 January, and is known weeks before. The site is built every day.
const thisYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
const rows = load('wages/provinces').filter(({ year }) => year <= thisYear);

export const wageYear = Number(rows.at(-1).year);

// The average price of a food in the cities and regencies of a province today, or null.
function provincePrice(id, province) {
  const prices = regencies
    .filter(({ provinceCode }) => provinceCode === province)
    .map(({ code }) => ministry.foodSeries(id).filled.get(code).at(-1))
    .filter((price) => price !== null);

  return prices.length ? prices.reduce((total, price) => total + price, 0) / prices.length : null;
}

// From the highest wage to the lowest. `buys` has how many kg, or litres, of each food a month of work pays for.
export const provinceWages = provinces
  .map(({ code, name }) => {
    const history = rows.flatMap((row) => (row[code] ? [{ year: Number(row.year), wage: Number(row[code]) }] : []));
    const { wage } = history.at(-1);

    return {
      code,
      name,
      wage,
      change: changeOf(wage, history.find(({ year }) => year === wageYear - 1)?.wage ?? null),
      history,
      buys: BASKET.map((id) => {
        const price = provincePrice(id, code);

        return { id, amount: price === null ? null : Math.round(wage / price) };
      }),
    };
  })
  .sort((a, b) => b.wage - a.wage);

export const wageOf = ({ provinceCode }) => provinceWages.find(({ code }) => code === provinceCode);

// Every place of a province has a row, or the decision says that it has no wage of its own. A decision that was not read
// must not look like that, so it stops the build.
export function checkDecisions(decisions, cityRows) {
  for (const { province, year, number, without } of decisions) {
    const found = cityRows
      .filter((row) => Number(row.year) === year && row.decision === number && row.code.startsWith(`${province}.`))
      .map(({ code }) => code);
    const expected = regencies.filter(({ provinceCode }) => provinceCode === province).map(({ code }) => code);

    if (String([...found, ...without].sort()) !== String(expected.sort())) {
      throw new Error(`Run "node scrapers/decisions.js": cities.csv does not have the wages of decision ${number}`);
    }
  }

  if (new Set(decisions.map(({ province, year }) => `${province} ${year}`)).size !== decisions.length) {
    throw new Error('decisions.json has two decisions about the same province and year');
  }
}

export const decisions = JSON.parse(readFileSync(path.join(DATA_DIR, 'wages/decisions.json'), 'utf8')).sort(
  (a, b) => a.province - b.province || a.year - b.year,
);
export const cityRows = load('wages/cities');
checkDecisions(decisions, cityRows);

const wageByCity = new Map(cityRows.map(({ year, code, wage }) => [`${year} ${code}`, Number(wage)]));

// The newest decision of a province that counts in a year, and the one about the next year. Each can be missing.
export function decisionsOf(province, year = thisYear) {
  const ofProvince = decisions.filter((decision) => decision.province === province);

  return {
    current: ofProvince.findLast((decision) => decision.year <= year),
    next: ofProvince.find((decision) => decision.year === year + 1),
  };
}

// The wage of a city or regency in the year of a decision. Null: it has none of its own, and the one of the province
// counts.
export const cityWage = (code, { year }) => wageByCity.get(`${year} ${code}`) ?? null;

export const cityWageChange = (code, decision) =>
  changeOf(cityWage(code, decision), cityWage(code, { year: decision.year - 1 }));
