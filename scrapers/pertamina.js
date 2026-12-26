// The fuel prices of Pertamina by region. Its address does not answer GitHub, so `home-fetcher/` saves the answer here
// first. Each file has a row for each time that a price changed.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';

const DAY = 86_400_000;
// Pertashop is a small shop in a village, where Pertamax is a little cheaper. The other one is sold in one province.
const NOT_USED = ['PERTAMAX PERTASHOP', 'PERTAMINA BIOSOLAR NON SUBSIDI'];
// In rupiah per litre.
const [LOWEST, HIGHEST] = [5000, 60_000];
const LARGEST_JUMP = 2;
// The container at home saves the date once a week.
const MAX_AGE = 15;
// Prices can change every month. After more days than this, a change between two lists can be missing.
const MAX_GAP = 35;

const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY;
const dayBefore = (date) => new Date(Date.parse(date) - DAY).toISOString().slice(0, 10);

// The source writes 24200, "Rp 10.000", and 0 for a fuel that is not sold there.
export function readPrice(text) {
  if (!/^(?:Rp ?)?(?:\d+|\d{1,3}(?:[.,]\d{3})+)$/.test(text)) {
    throw new Error(`"${text}" is not a price`);
  }

  const price = Number(text.replace(/\D/g, ''));

  if (price !== 0 && !(price >= LOWEST && price <= HIGHEST)) {
    throw new Error(`"${text}" is not a price of a litre`);
  }

  return price || null;
}

const sameNames = (found, expected) => found.toSorted().join('|') === expected.toSorted().join('|');

// The day when the list started, and for each fuel the price in each region.
export function readList(answer, { fuels, regions }) {
  const listed = answer.data.data;
  const names = listed.map(({ province }) => province);

  if (
    !sameNames(
      names,
      regions.map((region) => region.source_name),
    )
  ) {
    throw new Error(`Other regions than expected: ${names.join(', ')}`);
  }

  const products = [...fuels.map((fuel) => fuel.source_name), ...NOT_USED];
  const wrong = listed.find(
    (region) =>
      !sameNames(
        region.list_price.map(({ product }) => product),
        products,
      ),
  );

  if (wrong) {
    throw new Error(`${wrong.province} has other fuels than expected`);
  }

  const pricesOf = (fuel) =>
    regions.map(({ code, source_name: name }) => {
      const { list_price: list } = listed.find(({ province }) => province === name);

      return [code, readPrice(list.find(({ product }) => product === fuel.source_name).price)];
    });

  return {
    date: listed
      .flatMap((region) => region.list_price.map(({ updatedDate }) => updatedDate.slice(0, 10)))
      .sort()
      .at(-1),
    prices: Object.fromEntries(fuels.map((fuel) => [fuel.id, Object.fromEntries(pricesOf(fuel))])),
  };
}

// Adds a row when a price changed. `until` is empty in the last row, whose prices still count. `seen` is the last day
// when somebody saw the prices of that row.
export function addPrices(rows, prices, { start, seen }) {
  const last = rows.at(-1);
  const codes = Object.keys(prices);
  const priceBefore = (code) => Number(last[code]) || null;

  if (codes.every((code) => priceBefore(code) === prices[code])) {
    return rows;
  }

  for (const code of codes) {
    const [before, now] = [priceBefore(code), prices[code]];

    // The old lists sometimes missed a price that was there again later.
    if (before && !now) {
      throw new Error(
        `The price in ${code} is gone. When the fuel is really no longer sold there, add the row by hand`,
      );
    }

    if (before && !(now / before <= LARGEST_JUMP && before / now <= LARGEST_JUMP)) {
      throw new Error(`The price in ${code} jumped from ${before} to ${now}`);
    }
  }

  if (last.from > start) {
    throw new Error(`The new prices are of ${start}, and the last ones of ${last.from}`);
  }

  if (last.from === start) {
    return [...rows.slice(0, -1), { ...last, ...prices }];
  }

  const until = daysBetween(seen, start) > MAX_GAP ? seen : dayBefore(start);

  return [...rows.slice(0, -1), { ...last, until }, { from: start, until: '', ...prices }];
}

// `directory` ends with a slash, and `today` is a date.
export async function update(directory, today) {
  const load = async (name) => parseCsv(await readFile(`${directory}${name}.csv`, 'utf8'));
  const loadJson = async (name) => JSON.parse(await readFile(`${directory}${name}.json`, 'utf8'));
  const [fuels, regions] = await Promise.all([load('fuels'), load('regions')]);
  // The date of the last list, and the last day when it was seen.
  const saved = await loadJson('list');
  const list = readList(await loadJson('source/prices'), { fuels, regions });

  if (list.date < saved.date || !(list.date <= today)) {
    throw new Error(`The price list is of ${list.date}, and the last one was of ${saved.date}`);
  }

  // The source can also correct a price without a new date.
  const start = list.date > saved.date ? list.date : today;
  const checked = (await readFile(`${directory}source/checked.txt`, 'utf8')).trim();
  const header = ['from', 'until', ...regions.map(({ code }) => code)];
  const files = [];

  // All prices must be good before the first file changes.
  for (const { id } of fuels) {
    const before = await load(`prices/${id}`);

    try {
      const rows = addPrices(before, list.prices[id], { start, seen: saved.seen });

      if (rows !== before) {
        files.push([
          id,
          toCsv(
            header,
            rows.map((row) => header.map((column) => row[column])),
          ),
        ]);
      }
    } catch (error) {
      throw new Error(`${id}: ${error.message}`, { cause: error });
    }
  }

  for (const [id, csv] of files) {
    await writeFile(`${directory}prices/${id}.csv`, csv);
  }

  // A new answer arrives on the day when the container saw it. An old one was last seen on the day in the file.
  const isNew = files.length > 0 || list.date > saved.date;
  const seen = [saved.seen, isNew ? today : checked].sort().at(-1);

  await writeFile(`${directory}list.json`, `${JSON.stringify({ date: list.date, seen })}\n`);
  console.log(files.length ? `New prices: ${files.map(([id]) => id).join(', ')}` : 'No new prices');

  if (!(daysBetween(checked, today) <= MAX_AGE)) {
    throw new Error(`The container at home last checked the prices on ${checked}. See home-fetcher/README.md.`);
  }
}

if (import.meta.main) {
  // Jakarta is 7 hours ahead, and the runner has UTC.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

  await update(new URL('../data/fuel/', import.meta.url).pathname, today);
}
