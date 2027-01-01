// The prices of Bright Gas (LPG) at the agents of Pertamina, by region. The site does not answer GitHub, so the home
// fetcher in `datatins-scraper` saves the page here first. Each change of a price has two rows, one for each cylinder.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { isUnseen } from '../src/lib/fuel-prices.js';

// The columns have the picture of a cylinder as their name.
const SIZES = [
  { size: '5.5', picture: 'lpg-5-5-kg-slider' },
  { size: '12', picture: 'lpg-12-kg-slider' },
];
const NOT_SOLD = '*)';
// In rupiah per kilogram.
const [LOWEST, HIGHEST] = [8000, 50_000];
const LARGEST_JUMP = 2;
const MAX_DAYS_EARLY = 7;
const MONTHS = 'januari februari maret april mei juni juli agustus september oktober november desember'.split(' ');

export function readPrice(text, size) {
  const clean = text.trim();

  if (clean === NOT_SOLD) {
    return null;
  }

  const price = /^\d{2,3},\d{3}$/.test(clean) ? Number(clean.replace(',', '')) : 0;

  if (!(price / size >= LOWEST && price / size <= HIGHEST)) {
    throw new Error(`"${text}" is not a price of ${size} kg`);
  }

  return price;
}

function readDate(text) {
  const [, day, name, year] = /^Update per tanggal (\d{1,2}) (\w+) (\d{4})$/.exec(text.trim()) ?? [];
  const month = MONTHS.indexOf(name?.toLowerCase()) + 1;

  const date = `${year}-${String(month).padStart(2, '0')}-${day?.padStart(2, '0')}`;

  // 31 February becomes a day in March.
  if (!month || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error(`"${text}" has no date`);
  }

  return date;
}

// The day when the list started, and the price of each size in each region: null when Pertamina does not fill it there.
export function readList(answer, regions) {
  const blocks = Object.values(answer.data.content);
  const propsOf = (name) => blocks.filter(({ type }) => type.resolvedName === name).map(({ props }) => props);
  const [heading, table] = [propsOf('Heading'), propsOf('ProductTable')];

  if (heading.length !== 1 || table.length !== 1 || table[0].items.length !== 1) {
    throw new Error('The page has other parts than expected');
  }

  const rows = table[0].items[0].data;
  const names = rows.map(({ Wilayah: name }) => name).toSorted();

  if (
    names.join('|') !==
    regions
      .map((region) => region.source_name)
      .toSorted()
      .join('|')
  ) {
    throw new Error(`Other regions than expected: ${names.join(', ')}`);
  }

  const pricesOf = ({ size, picture }) =>
    regions.map(({ code, source_name: name }) => {
      const row = rows.find(({ Wilayah: region }) => region === name);
      const columns = Object.keys(row).filter((column) => column.includes(picture));

      if (columns.length !== 1 || Object.keys(row).length !== SIZES.length + 1) {
        throw new Error(`${name} has other columns than expected`);
      }

      return [code, readPrice(row[columns[0]], Number(size))];
    });

  const prices = Object.fromEntries(SIZES.map((item) => [item.size, Object.fromEntries(pricesOf(item))]));

  for (const { code, source_name: name } of regions) {
    const [small, large] = SIZES.map(({ size }) => prices[size][code]);

    if ((small === null) !== (large === null) || (large !== null && large <= small)) {
      throw new Error(`${name} has ${small} for the small cylinder and ${large} for the large one`);
    }
  }

  return { date: readDate(heading[0].text), prices };
}

const later = (...days) => days.sort().at(-1);

// The rows with the new prices, when one changed. They start on the day `start`.
export function addPrices(rows, prices, start) {
  const last = rows.slice(-SIZES.length);
  const isSame = last.every((row) =>
    Object.entries(prices[row.size]).every(([code, price]) => (Number(row[code]) || null) === price),
  );

  if (isSame) {
    return rows;
  }

  for (const row of last) {
    for (const [code, price] of Object.entries(prices[row.size])) {
      const before = Number(row[code]) || null;

      if (before && !(price / before <= LARGEST_JUMP && before / price <= LARGEST_JUMP)) {
        throw new Error(
          `The price of ${row.size} kg in ${code} went from ${before} to ${price}. When it is right, add it by hand`,
        );
      }
    }
  }

  // A newer list can start before the day on which we saw a correction without a date.
  const from = later(start, last[0].from);

  return [
    ...(from === last[0].from ? rows.slice(0, -SIZES.length) : rows),
    ...SIZES.map(({ size }) => ({ from, size, ...prices[size] })),
  ];
}

// `directory` ends with a slash, and `today` is a date.
export async function update(directory, today) {
  const load = async (name) => parseCsv(await readFile(`${directory}${name}.csv`, 'utf8'));
  const loadJson = async (name) => JSON.parse(await readFile(`${directory}${name}.json`, 'utf8'));
  const [regions, rows] = await Promise.all([load('regions'), load('prices')]);
  // The date of the last list, and the last day when it was seen.
  const saved = await loadJson('list');
  const { date, prices } = readList(await loadJson('source/page'), regions);
  // The container writes this day with each new answer, and once a week without one.
  const checked = (await readFile(`${directory}source/checked.txt`, 'utf8')).trim();

  // Pertamina publishes a list some hours before it starts.
  if (date > today && Date.parse(date) - Date.parse(today) <= MAX_DAYS_EARLY * 86_400_000) {
    console.log(`The list of ${date} waits for its first day`);

    return;
  }

  if (date < saved.date || date > today) {
    throw new Error(`The price list is of ${date}, and the last one was of ${saved.date}`);
  }

  // Pertamina can also correct a price without a new date.
  const newRows = addPrices(rows, prices, date > saved.date ? date : checked);
  const header = ['from', 'size', ...regions.map(({ code }) => code)];

  if (newRows !== rows) {
    await writeFile(
      `${directory}prices.csv`,
      toCsv(
        header,
        newRows.map((row) => header.map((column) => row[column])),
      ),
    );
  }

  await writeFile(`${directory}list.json`, `${JSON.stringify({ date, seen: later(checked, date) })}\n`);
  console.log(`${newRows === rows ? 'The same' : 'New'} prices, list of ${date}`);

  if (isUnseen(checked, today)) {
    throw new Error(
      `The container at home last checked the prices on ${checked}. See the datatins-scraper repository.`,
    );
  }
}

if (import.meta.main) {
  // Jakarta is 7 hours ahead, and the runner has UTC.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

  await update(new URL('../data/lpg/', import.meta.url).pathname, today);
}
