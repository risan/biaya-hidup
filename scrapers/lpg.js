// The prices of Bright Gas (LPG) at the agents of Pertamina, by region. The site does not answer GitHub, so `home-fetcher/`
// saves the page here first. Each list has two rows, one for each cylinder.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { isUnseen } from '../src/lib/fuel-prices.js';

const DATA = new URL('../data/lpg/', import.meta.url).pathname;
// The columns have the picture of a cylinder as their name.
const SIZES = [
  { size: '5.5', picture: 'lpg-5-5-kg-slider' },
  { size: '12', picture: 'lpg-12-kg-slider' },
];
const NOT_SOLD = '*)';
// In rupiah per kilogram.
const [LOWEST, HIGHEST] = [8000, 50_000];
const LARGEST_JUMP = 2;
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

  if (!month) {
    throw new Error(`"${text}" has no date`);
  }

  return `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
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

  return {
    date: readDate(heading[0].text),
    prices: Object.fromEntries(SIZES.map((item) => [item.size, Object.fromEntries(pricesOf(item))])),
  };
}

// The rows with a new list, when a price changed. A list with the same date is a correction.
export function addList(rows, { date, prices }) {
  const last = rows.slice(-SIZES.length);
  const isSame = last.every((row) =>
    Object.entries(prices[row.size]).every(([code, price]) => (Number(row[code]) || null) === price),
  );

  if (isSame) {
    return rows;
  }

  if (date < last[0].from) {
    throw new Error(`The new prices are of ${date}, and the last ones of ${last[0].from}`);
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

  return [
    ...(date === last[0].from ? rows.slice(0, -SIZES.length) : rows),
    ...SIZES.map(({ size }) => ({ from: date, size, ...prices[size] })),
  ];
}

async function main() {
  const [regions, rows] = await Promise.all(
    ['regions', 'prices'].map(async (name) => parseCsv(await readFile(`${DATA}${name}.csv`, 'utf8'))),
  );
  const list = readList(JSON.parse(await readFile(`${DATA}source/page.json`, 'utf8')), regions);
  const checked = (await readFile(`${DATA}source/checked.txt`, 'utf8')).trim();
  const header = ['from', 'size', ...regions.map(({ code }) => code)];

  await writeFile(
    `${DATA}prices.csv`,
    toCsv(
      header,
      addList(rows, list).map((row) => header.map((column) => row[column])),
    ),
  );
  console.log(`Price list of ${list.date}`);

  if (isUnseen(checked, new Date().toISOString().slice(0, 10))) {
    throw new Error(`The container at home last checked the prices on ${checked}. See home-fetcher/README.md.`);
  }
}

if (import.meta.main) {
  await main();
}
