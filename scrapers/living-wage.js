// The price of the foods of the living wage in each city and regency in a month, from the survey of the Ministry of Trade.
// `scrapers/sp2kp.js` already saved the daily prices of some of them.
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { fillPrices, median } from '../src/lib/living-wage-steps.js';
import { isoDay, readDays } from './pihps.js';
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

// The month before the one of `day`.
export const nextMonth = (month) => isoDay(Date.UTC(...month.split('-'))).slice(0, 7);
export const monthBefore = (day) => isoDay(Date.parse(`${day.slice(0, 7)}-01`) - 1).slice(0, 7);

// The foods of `--accept tempe,kangkung`. A typing error must not look like a change that nobody accepted.
export function readAccepted(text, ids) {
  const accepted = text
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const unknown = accepted.filter((id) => !ids.includes(id));

  if (unknown.length) {
    throw new Error(`There is no food ${unknown.join(', ')}. The foods are ${ids.join(', ')}`);
  }

  return accepted;
}

// The saved rows without those of `month`, which a second run replaces.
export function rowsBefore(saved, month) {
  const others = saved.filter((row) => row.month !== month);
  const last = others.at(-1)?.month;

  if (last && month < last) {
    throw new Error(`We already have ${last}, which is after ${month}`);
  }

  return others;
}

// `before` is the row of the same food in the last saved month. Somebody can accept a large change after a look at it.
export function checkRow(food, row, before, isAccepted = false) {
  const prices = Object.values(row).filter(Boolean);

  if (prices.length < FEWEST_CITIES) {
    throw new Error(`Only ${prices.length} cities have a price of ${food}`);
  }

  // Without a normal price in each province, some places would get no price at all.
  fillPrices(
    Object.entries(row).map(([code, price]) => ({ code, provinceCode: code.slice(0, 2), price: price || null })),
  );

  if (before && !isAccepted) {
    const change = median(prices) / median(Object.values(before).map(Number).filter(Boolean));

    if (change > LARGEST_JUMP || change < 1 / LARGEST_JUMP) {
      throw new Error(
        `The middle price of ${food} is ${change.toFixed(2)} times that of the last month. When it is right, run with --accept ${food}`,
      );
    }
  }
}

async function main() {
  const { values } = parseArgs({
    options: { month: { type: 'string' }, accept: { type: 'string', default: '' } },
  });
  // Jakarta is 7 hours ahead, and the runner has UTC.
  const today = isoDay(Date.now() + 7 * 3_600_000);
  const read = async (file) => parseCsv(await readFile(`${DATA}${file}.csv`, 'utf8'));
  const [allFoods, dailyFoods, regencies, saved] = await Promise.all(
    ['living-wage/foods', 'sp2kp/foods', 'regencies', 'living-wage/prices'].map(read),
  );
  const month = values.month ?? nextMonth(saved.at(-1).month);

  // The workflow tries on some days, and one good run for each month is enough.
  if (!values.month && month > monthBefore(today)) {
    console.log(`${saved.at(-1).month} is there already`);

    return;
  }

  const [year, number] = month.split('-').map(Number);
  const range = { from: `${month}-01`, to: isoDay(Date.UTC(year, number, 0)) };
  const dates = { start_date: range.from, end_date: range.to };
  const isDaily = ({ id }) => dailyFoods.some((food) => food.id === id);
  const codes = regencies.map(({ code }) => code);
  const names = new Map(regencies.map((row) => [row.code, row.source_name]));
  const provinces = [...new Set(codes.map((code) => code.slice(0, 2)))];
  const accepted = readAccepted(
    values.accept,
    allFoods.map(({ id }) => id),
  );

  const others = rowsBefore(saved, month);
  const lastMonth = others.at(-1)?.month;
  const rows = [];
  const problems = [];

  if (month > monthBefore(today)) {
    throw new Error(`${month} is not over yet`);
  }

  checkFoods(
    allFoods,
    await download('export-area-daily-json', {
      ...dates,
      level: LEVELS.country,
      variant_ids: '',
      kode_provinsi: '',
      kode_kab_kota: '',
      pasar_id: '',
    }),
  );

  async function collect(variant) {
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

    return days;
  }

  for (const food of allFoods) {
    const { id } = food;
    const days = isDaily(food) ? await readDays(`${DATA}sp2kp/${id}/${month}.csv`) : await collect(food.source_id);
    const row = rowOf(days, codes);

    // One run shows the problems of all foods.
    try {
      checkRow(
        id,
        row,
        others.find((item) => item.month === lastMonth && item.food === id),
        accepted.includes(id),
      );
    } catch (error) {
      problems.push(`${id}: ${error.message}`);
    }

    rows.push({ month, food: id, ...row });
    console.log(`${id}: ${Object.values(row).filter(Boolean).length} cities`);
  }

  if (problems.length) {
    throw new Error(problems.join('\n'));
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
