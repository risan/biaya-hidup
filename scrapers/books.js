// The rent of a house, school fees and the fare of city transport in 150 cities and regencies, from two yearly books with
// consumer prices of Statistics Indonesia (BPS). They are PDF files, and BPS has no table with these numbers.
import './browser.js';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { extractText } from 'unpdf';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { ask } from './bps.js';

const DATA = new URL('../data/', import.meta.url).pathname;
const PLACES = 150;
const PAGES_OF_TABLE = 5;
// The books of 2024 and 2025 came in April and in June of the next year.
const LATEST_MONTH = 9;
// The title of a book has the names of its groups. `files` has the tables that we save, `min` and `max` the rupiah that a price
// can have, and `hasGaps` whether BPS has no price in some places.
export const BOOKS = [
  {
    id: 'homes',
    groups: 'Perumahan, Air, Listrik, dan Bahan Bakar Rumah Tangga',
    files: [
      {
        name: 'rent',
        min: 50_000,
        max: 20_000_000,
        tables: [
          { kind: 'kontrak', title: 'Tarif Kontrak Rumah (Rp/bulan)' },
          { kind: 'sewa', title: 'Tarif Sewa Rumah (Rp/bulan)' },
        ],
      },
    ],
  },
  {
    id: 'services',
    groups: 'Kesehatan, Transportasi, dan Pendidikan',
    files: [
      {
        name: 'school',
        hasGaps: true,
        min: 5_000,
        max: 20_000_000,
        tables: [
          { kind: 'tk', title: 'Tarif Taman Kanak-kanak (Rp/bulan)' },
          { kind: 'sd', title: 'Tarif Uang Sekolah Dasar Swasta (Rp/bulan)' },
          { kind: 'smp', title: 'Tarif Uang Sekolah Menengah Pertama Swasta (Rp/bulan)' },
          { kind: 'sma', title: 'Tarif Uang Sekolah Menengah Atas Swasta (Rp/bulan)' },
          { kind: 'kuliah', title: 'Tarif Akademi/ Perguruan Tinggi (Rp/bulan)' },
        ],
      },
      {
        name: 'transport',
        hasGaps: true,
        min: 1_000,
        max: 100_000,
        tables: [{ kind: 'angkutan', title: 'Tarif Angkutan Dalam Kota (Rp/penumpang)' }],
      },
    ],
  },
];
const TITLE = 'Harga Konsumen Beberapa Barang dan Jasa Kelompok';
const NOT_KNOWN = '...';
// A number, the name of a place, the price in each of the 12 months, and their average. A "1" after the name is a note: the
// quality of what BPS asks for has changed.
const ROW = /^(\d{1,3}) (\p{Lu}[\p{L}.' -]*?)(?: ?1)?((?: (?:\d{1,3}(?:\.\d{3})+|\.{3})){13})(?= |$)/gmu;

const lettersOf = (name) => name.toUpperCase().replace(/[^A-Z]/g, '');

export const titleOf = ({ groups }, year) => `${TITLE} ${groups} 150 Kabupaten/Kota di Indonesia ${year}`;

// The page about a book.
export function pageOf({ pub_id: id, rl_date: date }) {
  if (!/^[0-9a-f]{24}$/.test(id) || !/^\d{4}-\d\d-\d\d$/.test(date)) {
    throw new Error(`Unexpected book ${id} of ${date}`);
  }

  return `https://www.bps.go.id/id/publication/${date.replaceAll('-', '/')}/${id}`;
}

// The code of each name that BPS uses for its 150 places. The book leaves out "Kota" or "Kab." where that is clear.
export function namesOf(places) {
  const codes = new Map();

  for (const { code, monthly_name: monthly, yearly_id: id, yearly_name: yearly } of places) {
    if (!id) {
      continue;
    }

    for (const name of [monthly, yearly].flatMap((full) => [full, full.replace(/^(?:KOTA|KAB) /, '')])) {
      const letters = lettersOf(name);

      codes.set(letters, new Set([...(codes.get(letters) ?? []), code]));
    }
  }

  return new Map([...codes].filter(([, found]) => found.size === 1).map(([name, [code]]) => [name, code]));
}

// The average of a year in each place: code -> rupiah, or null where BPS has no price.
export function readTable(pages, names, { title, year, min, max, hasGaps }) {
  // The list of tables has the title too, but no rows.
  const first = pages.findIndex((page) => page.includes(`${title}, ${year}`) && /^1 \p{Lu}/mu.test(page));

  if (first === -1) {
    throw new Error(`The book has no table "${title}, ${year}"`);
  }

  const prices = {};
  let count = 0;

  for (const page of pages.slice(first, first + PAGES_OF_TABLE)) {
    for (const [, number, name, cells] of page.matchAll(ROW)) {
      const code = names.get(lettersOf(name));
      const texts = cells.trim().split(' ');

      count += 1;

      if (Number(number) !== count || !code || code in prices) {
        throw new Error(`Row ${count} of "${title}" is ${number} ${name}`);
      }

      if (hasGaps && texts.every((text) => text === NOT_KNOWN)) {
        prices[code] = null;
        continue;
      }

      const values = texts.map((text) => Number(text.replaceAll('.', '')));
      const average = values.pop();
      const total = values.reduce((sum, value) => sum + value, 0);

      if (values.some((value) => !(value >= min && value <= max)) || !(Math.abs(total / 12 - average) <= 1)) {
        throw new Error(`Unexpected prices of "${title}" in ${name}`);
      }

      prices[code] = average;
    }
  }

  if (count !== PLACES) {
    throw new Error(`"${title}" has ${count} places`);
  }

  return prices;
}

// The book of a year, or null when BPS does not have it yet. `month` is the month of today, from 1 to 12.
export function findBook(books, wanted, { year, month }) {
  const book = books.find(({ title }) => title.trim() === titleOf(wanted, year));

  if (book) {
    return book;
  }

  if (books.length || month >= LATEST_MONTH) {
    throw new Error(
      `BPS has no book about ${wanted.groups} of ${year}, but: ${books.map(({ title }) => title).join('; ') || 'nothing'}`,
    );
  }

  return null;
}

// The address has a token, and an error of `fetch` can have the address, so neither goes into a message.
async function readBook({ pdf }) {
  try {
    const response = await fetch(pdf, { signal: AbortSignal.timeout(120_000) });

    if (response.ok) {
      const { text } = await extractText(new Uint8Array(await response.arrayBuffer()));

      return text;
    }
  } catch {}

  throw new Error('The book could not be downloaded or read');
}

const fileOf = (name) => `${DATA}${name}/prices.csv`;
const readCsv = async (file) => parseCsv(await readFile(file, 'utf8'));

async function saveBook(wanted, places, { year, month, isAgain }) {
  const files = await Promise.all(
    wanted.files.map(async (file) => ({ ...file, saved: await readCsv(fileOf(file.name)) })),
  );

  if (!isAgain && files.every(({ saved }) => saved.some((row) => row.year === String(year)))) {
    console.log(`We already have ${year} of ${wanted.groups}`);

    return;
  }

  // The first group is enough to find the book, also after a change in the rest of the title.
  const keyword = `${TITLE} ${wanted.groups.split(',')[0]}`;
  const answer = await ask(
    `list/model/publication/lang/ind/domain/0000/keyword/${encodeURIComponent(keyword)}/year/${year + 1}`,
    `The books of ${year + 1}`,
  );
  const books = (answer?.data[1] ?? []).filter(({ title }) => title.trim().startsWith(keyword));
  const book = findBook(books, wanted, { year, month });

  if (!book) {
    console.log(`BPS has no book of ${year} about ${wanted.groups} yet`);

    return;
  }

  const text = await readBook(book);
  const url = pageOf(book);
  const names = namesOf(places);
  const header = [
    'year',
    'kind',
    'url',
    ...places.filter(({ yearly_id: id, code }) => id && code !== '00').map(({ code }) => code),
  ];
  // Nothing is saved when one of the tables is wrong.
  const results = files.map(({ name, tables, saved, ...limits }) => ({
    name,
    rows: [
      ...saved.filter((row) => row.year !== String(year)),
      ...tables.map(({ kind, title }) => ({
        year: String(year),
        kind,
        url,
        ...readTable(text, names, { title, year, ...limits }),
      })),
    ].sort((a, b) => a.year - b.year),
  }));

  for (const { name, rows } of results) {
    await writeFile(
      fileOf(name),
      toCsv(
        header,
        rows.map((row) => header.map((column) => row[column])),
      ),
    );
    console.log(`Saved ${year} of ${name}`);
  }
}

async function main() {
  const { values } = parseArgs({ options: { year: { type: 'string' }, book: { type: 'string' } } });
  const wanted = BOOKS.filter(({ id }) => id === (values.book ?? id));

  if (!wanted.length) {
    throw new Error(`There is no book "${values.book}"`);
  }

  if (!process.env.BPS_API_KEY) {
    throw new Error('BPS_API_KEY is empty');
  }

  const now = new Date(Date.now() + 7 * 3_600_000);
  const year = Number(values.year ?? now.getUTCFullYear() - 1);
  const places = await readCsv(`${DATA}inflation/places.csv`);

  for (const book of wanted) {
    await saveBook(book, places, { year, month: now.getUTCMonth() + 1, isAgain: Boolean(values.year) });
  }
}

if (import.meta.main) {
  await main();
}
