// The fuel prices of Pertamina by region. Its address does not answer GitHub, so the home fetcher in `datatins-scraper`
// saves the answer here first. Each file has a row for each time that a price changed.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { addDays, isUnseen } from '../src/lib/fuel-prices.js';

// Pertashop is a small shop in a village, where Pertamax is a little cheaper. The other one is sold in one province.
const NOT_USED = ['PERTAMAX PERTASHOP', 'PERTAMINA BIOSOLAR NON SUBSIDI'];
// In rupiah per litre.
const [LOWEST, HIGHEST] = [5000, 60_000];
const LARGEST_JUMP = 2;
const MAX_DAYS_EARLY = 7;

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

// Adds a row when a price changed, or when a newer list comes after a time in which nobody saw the prices. `until` is
// empty in the last row, whose prices still count. `seen` is the last day when somebody saw the prices of that row.
export function addPrices(rows, prices, { start, seen, isNewer }) {
  const last = rows.at(-1);
  const codes = Object.keys(prices);
  const priceBefore = (code) => Number(last[code]) || null;
  const hasGap = isUnseen(seen, start);

  if (codes.every((code) => priceBefore(code) === prices[code]) && !(isNewer && hasGap)) {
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

  const until = hasGap ? seen : addDays(start, -1);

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

  // As with LPG, Pertamina can publish a list before it starts.
  if (list.date > today && list.date <= addDays(today, MAX_DAYS_EARLY)) {
    console.log(`The list of ${list.date} waits for its first day`);

    return;
  }

  if (list.date < saved.date || !(list.date <= today)) {
    throw new Error(`The price list is of ${list.date}, and the last one was of ${saved.date}`);
  }

  // The container writes this day with each new answer, and once a week without one.
  const checked = (await readFile(`${directory}source/checked.txt`, 'utf8')).trim();
  // The source can also correct a price without a new date.
  const isNewer = list.date > saved.date;
  const start = isNewer ? list.date : checked;
  const header = ['from', 'until', ...regions.map(({ code }) => code)];
  const files = [];

  // All prices must be good before the first file changes.
  for (const { id } of fuels) {
    const before = await load(`prices/${id}`);

    try {
      const rows = addPrices(before, list.prices[id], { start, seen: saved.seen, isNewer });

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

  // A list can appear some days before it starts.
  const seen = [saved.seen, checked, list.date].sort().at(-1);

  await writeFile(`${directory}list.json`, `${JSON.stringify({ date: list.date, seen })}\n`);
  console.log(files.length ? `New prices: ${files.map(([id]) => id).join(', ')}` : 'No new prices');

  if (isUnseen(checked, today)) {
    throw new Error(
      `The container at home last checked the prices on ${checked}. See the datatins-scraper repository.`,
    );
  }
}

if (import.meta.main) {
  // Jakarta is 7 hours ahead, and the runner has UTC.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

  await update(new URL('../data/fuel/', import.meta.url).pathname, today);
}
