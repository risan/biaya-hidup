// What people earn and spend, and the poverty line, from Statistics Indonesia (BPS): wages and spending of each province,
// and the poverty line and the share of poor people also of each city and regency.
import { provinces, regencies } from './data.js';
import { COUNTRY } from './inflation.js';
import { changeOf } from './prices.js';
import { load } from './survey.js';
import { provinceWages } from './wages.js';

const FILES = {
  wage: 'wages',
  spending: 'spending',
  line: 'poverty-line',
  poor: 'poor-share',
};
const read = (file) => load(`income/${file}`);
const rows = Object.fromEntries(Object.entries(FILES).map(([measure, file]) => [measure, read(file)]));
const food = read('spending-food').at(-1);
const numberOf = (row, code) => (row?.[code] ? Number(row[code]) : null);

// The periods of a measure, such as 2026, or 2026-02 for a wage.
export const incomePeriods = (measure) => rows[measure].map(({ date }) => date);
export const incomePeriod = (measure) => rows[measure].at(-1).date;
export const incomeOf = (measure, code) => numberOf(rows[measure].at(-1), code);

const yearBefore = (period) => period.replace(/^\d+/, (year) => year - 1);

function measureOf(measure, code) {
  const value = incomeOf(measure, code);
  const before = rows[measure].find(({ date }) => date === yearBefore(incomePeriod(measure)));

  return {
    value,
    change: changeOf(value, numberOf(before, code)),
    history: rows[measure].map((row) => numberOf(row, code)),
  };
}

const measuresOf = (code) =>
  Object.fromEntries(Object.keys(FILES).map((measure) => [measure, measureOf(measure, code)]));

export const foodShareOf = (code) => numberOf(food, code) / incomeOf('spending', code);

// The average wage next to the minimum wage (UMP) of the same year, or of the newest year that the ministry has. Null for a
// province without that UMP.
export const minimumYear = Math.min(
  Number(incomePeriod('wage').slice(0, 4)),
  Math.max(...provinceWages.flatMap(({ history }) => history.map(({ year }) => year))),
);

export function wageShareOf(code) {
  const { history } = provinceWages.find((province) => province.code === code);
  const minimum = history.find(({ year }) => year === minimumYear);

  return minimum ? incomeOf('wage', code) / minimum.wage : null;
}

// The poverty lines of the World Bank are the same for all countries: this one is for countries with an income like that of
// Indonesia. The World Bank and BPS gave its value in rupiah together, in September 2026.
export const WORLD_BANK_LINE = {
  year: 2025,
  rupiah: Math.round((51_087 * 365) / 12 / 10_000) * 10_000,
  url: 'https://www.worldbank.org/en/news/statement/2026/09/09/joint-statement-bps-wb-on-indonesia-poverty-figures',
};
// From old to new: { year, share }.
export const worldBankShares = read('world-bank').map((row) => ({ year: row.year, share: Number(row['usd_8.30']) }));

export const incomeCountry = { code: COUNTRY, ...measuresOf(COUNTRY), foodShare: foodShareOf(COUNTRY) };

export const incomeProvinces = provinces.map(({ code, name }) => ({
  code,
  name,
  ...measuresOf(code),
  foodShare: foodShareOf(code),
  wageShare: wageShareOf(code),
  cities: regencies
    .filter(({ provinceCode }) => provinceCode === code)
    .map((region) => ({
      code: region.code,
      name: region.name,
      slug: region.slug,
      line: incomeOf('line', region.code),
      poor: incomeOf('poor', region.code),
    })),
}));
