// The fuel prices of Pertamina by region. Its address does not answer GitHub, so `home-fetcher/` saves the answer here
// first. Each file has a row for each time that a price changed.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';

const DATA = new URL('../data/fuel/', import.meta.url).pathname;
const DAY = 86_400_000;
// Pertashop is a small shop in a village, where Pertamax is a little cheaper. The other one is sold in one province.
const NOT_USED = ['PERTAMAX PERTASHOP', 'PERTAMINA BIOSOLAR NON SUBSIDI'];
// In rupiah per litre.
const [LOWEST, HIGHEST] = [5000, 60_000];
const LARGEST_JUMP = 2;
// The container at home saves the date once a week.
const MAX_AGE = 15;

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

// For each fuel, the day when its price list started and the price in each region.
export function readPrices(answer, { fuels, regions }) {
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

  return fuels.map((fuel) => {
    const found = regions.map((region) =>
      listed
        .find(({ province }) => province === region.source_name)
        .list_price.find(({ product }) => product === fuel.source_name),
    );
    const prices = Object.fromEntries(regions.map(({ code }, index) => [code, readPrice(found[index].price)]));

    if (Object.values(prices).every((price) => price === null)) {
      throw new Error(`${fuel.name} has no price at all`);
    }

    return {
      id: fuel.id,
      from: found
        .map(({ updatedDate }) => updatedDate.slice(0, 10))
        .sort()
        .at(-1),
      prices,
    };
  });
}

// Adds a row when a price changed. `until` is empty in the last row, whose prices still count.
export function addPrices(rows, { id, from, prices }, today) {
  const last = rows.at(-1);
  const codes = Object.keys(prices);
  const priceBefore = (code) => Number(last[code]) || null;

  if (codes.every((code) => priceBefore(code) === prices[code])) {
    return rows;
  }

  for (const code of codes) {
    const change = priceBefore(code) && prices[code] ? prices[code] / priceBefore(code) : 1;

    if (change > LARGEST_JUMP || change < 1 / LARGEST_JUMP) {
      throw new Error(`${id} jumped from ${priceBefore(code)} to ${prices[code]} in ${code}`);
    }
  }

  if (!(from <= today)) {
    throw new Error(`${id} has a price list of ${from}`);
  }

  // The source can also correct a price without a new date.
  const start = from <= last.from ? today : from;

  if (last.from === start) {
    return [...rows.slice(0, -1), { ...last, ...prices }];
  }

  return [...rows.slice(0, -1), { ...last, until: dayBefore(start) }, { from: start, until: '', ...prices }];
}

async function main() {
  const load = async (name) => parseCsv(await readFile(`${DATA}${name}.csv`, 'utf8'));
  const [fuels, regions] = await Promise.all([load('fuels'), load('regions')]);
  const answer = JSON.parse(await readFile(`${DATA}source/prices.json`, 'utf8'));
  // Jakarta is 7 hours ahead, and the runner has UTC.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const header = ['from', 'until', ...regions.map(({ code }) => code)];
  const files = [];

  // All prices must be good before the first file changes.
  for (const list of readPrices(answer, { fuels, regions })) {
    const saved = await load(`prices/${list.id}`);
    const rows = addPrices(saved, list, today);

    if (rows !== saved) {
      files.push([
        list.id,
        toCsv(
          header,
          rows.map((row) => header.map((column) => row[column])),
        ),
      ]);
    }
  }

  for (const [id, csv] of files) {
    await writeFile(`${DATA}prices/${id}.csv`, csv);
  }

  console.log(files.length ? `New prices: ${files.map(([id]) => id).join(', ')}` : 'No new prices');

  const checked = (await readFile(`${DATA}source/checked.txt`, 'utf8')).trim();

  if (!((Date.parse(today) - Date.parse(checked)) / DAY <= MAX_AGE)) {
    throw new Error(`The container at home last checked the prices on ${checked}. See home-fetcher/README.md.`);
  }
}

if (import.meta.main) {
  await main();
}
