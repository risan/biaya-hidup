// The price of the foods of the living wage in each city and regency in a month, from the survey of the Ministry of Trade.
// `scrapers/sp2kp.js` has the daily prices of the other ones.
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { median } from '../src/lib/living-wage-steps.js';
import { isoDay } from './pihps.js';
import { checkFoods, download, LEVELS, readAnswer } from './sp2kp.js';

const DATA = new URL('../data/', import.meta.url).pathname;
// Of 514. In November 2026, each food had at least 450.
const FEWEST_CITIES = 350;
const LARGEST_JUMP = 1.6;

// The row of a food: a mistake on one day does not change the middle price of the month.
export function rowOf(days, codes) {
  return Object.fromEntries(
    codes.map((code) => {
      const prices = [...days.values()].map((day) => day[code]).filter(Boolean);

      return [code, prices.length ? Math.round(median(prices)) : ''];
    }),
  );
}

// `before` is the row of the same food in the last saved month.
export function checkRow(food, row, before) {
  const prices = Object.values(row).filter(Boolean);

  if (prices.length < FEWEST_CITIES) {
    throw new Error(`Only ${prices.length} cities have a price of ${food}`);
  }

  if (before) {
    const change = median(prices) / median(Object.values(before).map(Number).filter(Boolean));

    if (change > LARGEST_JUMP || change < 1 / LARGEST_JUMP) {
      throw new Error(`The middle price of ${food} is ${change.toFixed(2)} times that of the last month`);
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: { month: { type: 'string' } } });
  // The first day of this month in Jakarta, and then the last day before it.
  const thisMonth = isoDay(Date.now() + 7 * 3_600_000).slice(0, 7);
  const month = values.month ?? isoDay(Date.parse(`${thisMonth}-01`) - 1).slice(0, 7);
  const [year, number] = month.split('-').map(Number);
  const range = { from: `${month}-01`, to: isoDay(Date.UTC(year, number, 0)) };
  const dates = { start_date: range.from, end_date: range.to };
  const read = async (file) => parseCsv(await readFile(`${DATA}${file}.csv`, 'utf8'));
  const [allFoods, dailyFoods, regencies, saved] = await Promise.all(
    ['living-wage/foods', 'sp2kp/foods', 'regencies', 'living-wage/prices'].map(read),
  );
  const foods = allFoods.filter(({ id }) => !dailyFoods.some((food) => food.id === id));
  const codes = regencies.map(({ code }) => code);
  const names = new Map(regencies.map((row) => [row.code, row.source_name]));
  const provinces = [...new Set(codes.map((code) => code.slice(0, 2)))];
  const others = saved.filter((row) => row.month !== month);
  const lastMonth = others.at(-1)?.month;
  const rows = [];

  if (month >= thisMonth || (lastMonth && month < lastMonth)) {
    throw new Error(`Ask for a month that is over, and not before ${lastMonth}`);
  }

  checkFoods(
    foods,
    await download('export-area-daily-json', {
      ...dates,
      level: LEVELS.country,
      variant_ids: '',
      kode_provinsi: '',
      kode_kab_kota: '',
      pasar_id: '',
    }),
  );

  for (const { id, source_id: variant } of foods) {
    const days = new Map();

    for (const province of provinces) {
      const answer = await download('export-variant-daily-json', {
        ...dates,
        level: LEVELS.cities,
        variant_id: variant,
        kode_provinsi: province,
        kode_kab_kota: '',
      });

      for (const [day, prices] of readAnswer(answer, names, { province, ...range })) {
        days.set(day, { ...days.get(day), ...prices });
      }
    }

    const row = rowOf(days, codes);

    checkRow(
      id,
      row,
      others.find((item) => item.month === lastMonth && item.food === id),
    );
    rows.push({ month, food: id, ...row });
    console.log(`${id}: ${Object.values(row).filter(Boolean).length} cities`);
  }

  const header = ['month', 'food', ...codes];

  await writeFile(
    `${DATA}living-wage/prices.csv`,
    toCsv(
      header,
      [...others, ...rows].map((row) => header.map((column) => row[column])),
    ),
  );
}

if (import.meta.main) {
  await main();
}
