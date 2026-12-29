// The minimum wage of a month: of each province (UMP), by year, from the Ministry of Manpower, and of cities and
// regencies (UMK), from the decisions of the governors.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { provinces, regencies } from './data.js';
import { coverageOf, isWage } from './decisions.js';
import { ministry } from './ministry.js';
import { changeOf } from './prices.js';
import { DATA_DIR, load } from './survey.js';

// What a wage buys: a cheap and an expensive food, and two between them.
const BASKET = ['beras-medium', 'telur-ayam', 'minyakita', 'daging-sapi'];

// A new wage starts on 1 January, and is known weeks before. The site is built every day.
const thisYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
const ministryRows = load('wages/provinces');
const rows = ministryRows.filter(({ year }) => year <= thisYear);

export const MINISTRY_URL = 'https://satudata.kemnaker.go.id/data';

export const wageYear = Number(rows.at(-1).year);

// The cost of a decent life (KHL) of each province. The governors use it for the minimum wage of the next year, so it
// waits for that year.
const costs = load('wages/khl').findLast(({ year }) => Number(year) < wageYear);

export const costYear = Number(costs.year);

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
    const cost = Number(costs[code]);

    return {
      code,
      name,
      wage,
      change: changeOf(wage, history.find(({ year }) => year === wageYear - 1)?.wage ?? null),
      history,
      cost,
      costShare: history.find(({ year }) => year === costYear + 1).wage / cost,
      buys: BASKET.map((id) => {
        const price = provincePrice(id, code);

        return { id, amount: price === null ? null : Math.round(wage / price) };
      }),
    };
  })
  .sort((a, b) => b.wage - a.wage);

export const wageOf = ({ provinceCode }) => provinceWages.find(({ code }) => code === provinceCode);

// A decision that was not read must not look like places without a wage of their own, so it stops the build.
export function checkDecisions(decisions, cityRows) {
  const unread = decisions.find((decision) => !coverageOf(decision, cityRows, regencies).isComplete);

  if (unread) {
    throw new Error(
      `Run "node scrapers/decisions.js": cities.csv does not have the wages of ${unread.province} in ${unread.year}`,
    );
  }

  const isAddress = (url) => /^https?:$/.test(URL.parse(url)?.protocol);
  const wrong = decisions.find(
    ({ files, ump, umpUrl }) => !isWage(ump) || !(isAddress(umpUrl) || (files.length && umpUrl === undefined)),
  );

  if (wrong) {
    throw new Error(`Wrong "ump" or "umpUrl" for ${wrong.province} in ${wrong.year}`);
  }

  const unsure = decisions.find(
    ({ files, without }) => without.length && files.length > 1 && !files.some(({ isMinistry }) => isMinistry),
  );

  if (unsure) {
    throw new Error(`No file says that a place in ${unsure.province} has no wage of its own in ${unsure.year}`);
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

export const hasCities = (decision) => coverageOf(decision, cityRows, regencies).hasCities;

const rowByCity = new Map(cityRows.map((row) => [`${row.year} ${row.code}`, row]));

// The newest decision of a province that counts in a year, and the one about the next year. Each can be missing.
export function decisionsOf(province, year = thisYear) {
  const ofProvince = decisions.filter((decision) => decision.province === province);

  return {
    current: ofProvince.findLast((decision) => decision.year <= year),
    next: ofProvince.find((decision) => decision.year === year + 1),
  };
}

// The wage of a city or regency in the year of a decision. Null: it has none of its own, and the one of the province
// counts, or `isUnknown`.
export function cityWage(code, { year }) {
  const row = rowByCity.get(`${year} ${code}`);

  return row ? Number(row.wage) : null;
}

// The file with the wage of a city or regency, or the one that says that it has none: only the regulation of the ministry
// can say that when there are more files.
export const fileOf = (code, { year, files }) =>
  files.find(({ number }) => number === rowByCity.get(`${year} ${code}`)?.decision) ??
  files.find(({ isMinistry }) => isMinistry || files.length === 1);

export const isUnknown = (code, { unknown = [] }) => unknown.includes(code);

export const cityWageChange = (code, decision) =>
  changeOf(cityWage(code, decision), cityWage(code, { year: decision.year - 1 }));

// The minimum wage that counts in a city or regency: { year, wage, isOwn, isSure }. It is not sure when the place can have a
// higher one of its own in that year, which we do not know.
export function minimumWageOf({ code, provinceCode }, year = thisYear) {
  const { current } = decisionsOf(provinceCode, year);
  const province = provinceWageIn(provinceCode, year);
  const isNew = current?.year === province.year;
  const own = isNew ? cityWage(code, current) : null;

  return own === null
    ? {
        year: province.year,
        wage: province.wage,
        isOwn: false,
        // The cities of Jakarta may not have a minimum wage of their own.
        isSure: provinceCode === '31' || (isNew && !isUnknown(code, current)),
      }
    : { year: current.year, wage: own, isOwn: true, isSure: true };
}

// The wage of a province in exactly this year, and the page that has it: the one of the ministry, or else of our decision.
export function umpOf(province, year, official = ministryRows) {
  const wage = official.find((row) => Number(row.year) === year)?.[province];

  if (wage) {
    return { year, wage: Number(wage), url: MINISTRY_URL };
  }

  const { ump, umpUrl } = decisions.find((decision) => decision.province === province && decision.year === year);

  return { year, wage: ump, url: umpUrl };
}

// The newest wage of a province in a year. In the first weeks the ministry does not have it yet, but the decision does.
export function provinceWageIn(province, year = thisYear) {
  const { history } = wageOf({ provinceCode: province });
  const official = history.findLast((item) => item.year <= year);
  const { current } = decisionsOf(province, year);
  const newest = umpOf(province, Math.max(official.year, current?.year ?? 0));
  const before = history.find((item) => item.year === newest.year - 1)?.wage ?? null;

  return { ...newest, change: changeOf(newest.wage, before) };
}
