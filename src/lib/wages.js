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

const rows = load('wages/provinces');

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

export const decisions = JSON.parse(readFileSync(path.join(DATA_DIR, 'wages/decisions.json'), 'utf8'));

const wageByCity = new Map(load('wages/cities').map(({ year, code, wage }) => [`${year} ${code}`, Number(wage)]));
const cityWage = (year, code) => wageByCity.get(`${year} ${code}`) ?? null;

// A new wage starts on 1 January, and the decision comes weeks before. The site is built every day.
const thisYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();

// The newest decision of a governor that counts in a year, or undefined.
export const decisionOf = (province, year = thisYear) =>
  decisions.filter((decision) => decision.province === province && decision.year <= year).at(-1);

// The wage is null when the governor set none for this city, so that the one of the province counts. The result is null
// when this site has no decision of the province. `next` has the wage of the next year, when it is known.
export function cityWageOf({ code, provinceCode }, year = thisYear) {
  const decision = decisionOf(provinceCode, year);

  if (!decision) {
    return null;
  }

  const wage = cityWage(decision.year, code);
  const next = decisions.find((item) => item.province === provinceCode && item.year === year + 1);

  return {
    decision,
    wage,
    change: wage === null ? null : changeOf(wage, cityWage(decision.year - 1, code)),
    next: next ? { decision: next, wage: cityWage(next.year, code) } : null,
  };
}
