// The minimum wage of each province (UMP) by year, from the Excel files of the Ministry of Manpower.
import { readFile, writeFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { wait } from './pihps.js';

const LIST = 'https://satudata.kemnaker.go.id/api/v1/data/list_data?page=1&limit=100&search=UMP';
const DATA = new URL('../data/', import.meta.url).pathname;
const FILE = `${DATA}wages/provinces.csv`;
const TITLE = /^(Nilai )?(UMP|Upah Minimum Provinsi)\b.*\bTahun \d{4}/;
const AVERAGE = 'rata-rata';
const NAMES_THERE = { 'Bangka Belitung': '19', 'DI. Yogyakarta': '34' };
// No minimum wage of a month was ever outside this range in these years.
const [LOWEST, HIGHEST] = [1_000_000, 20_000_000];
// The latest file so far came in March.
const LATE_MONTH = 4;

const decode = (text) =>
  text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
const textsOf = (xml) => [...xml.matchAll(/<t(?: [^>]*)?>([^<]*)<\/t>/g)].map(([, text]) => decode(text)).join('');

// The rows of the first sheet, as { A: 1, B: 'Aceh', C: 3932552 }.
export function readSheet(bytes) {
  const files = unzipSync(bytes);
  const read = (name) => (files[name] ? strFromU8(files[name]) : '');
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>(.*?)<\/si>/gs)].map(([, item]) => textsOf(item));

  return [...read('xl/worksheets/sheet1.xml').matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, row]) =>
    Object.fromEntries(
      [...row.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].flatMap(([, column, attributes, cell]) => {
        const type = attributes.match(/ t="(\w+)"/)?.[1];
        const value = cell?.match(/<v>([^<]*)<\/v>/)?.[1];

        if (type === 'inlineStr') {
          return [[column, textsOf(cell).trim()]];
        }

        if (value === undefined) {
          return [];
        }

        return [[column, type === 's' ? shared[value].trim() : type === 'str' ? decode(value).trim() : Number(value)]];
      }),
    ),
  );
}

// The column of each year. A file about one year has the year only in its title.
function yearColumns(rows) {
  const provinceRow = rows.findIndex((row) => Object.values(row).includes('Provinsi'));
  const header = Object.entries(rows[provinceRow] ?? {});
  const years = header.flatMap(([column, value]) => {
    const year = String(value).match(/20\d\d/)?.[0];

    return year ? [[column, year]] : [];
  });

  if (years.length) {
    return years;
  }

  const year = rows
    .slice(0, Math.max(provinceRow, 0))
    .flatMap((row) => Object.values(row))
    .map((value) => String(value).match(/^Tahun (20\d\d)$/)?.[1])
    .find(Boolean);
  const columns = header.filter(([, value]) => /^(UMP|Upah Minimum)/.test(value));

  if (!year || columns.length !== 1) {
    throw new Error('No year, or not one column with the wages');
  }

  return [[columns[0][0], year]];
}

// Returns year -> province code -> wage. `codes` has the code by name.
export function readWages(rows, codes) {
  const wages = new Map();

  for (const [column, year] of yearColumns(rows)) {
    const found = {};
    let average = null;

    for (const row of rows) {
      const name = Object.values(row).find((value) => typeof value === 'string');
      const wage = row[column];

      if (name?.toLowerCase() === AVERAGE) {
        average ??= wage;
      }

      if (!codes.has(name) || typeof wage !== 'number') {
        continue;
      }

      if (wage < LOWEST || wage > HIGHEST) {
        throw new Error(`Unexpected wage ${wage} for ${name} in ${year}`);
      }

      found[codes.get(name)] = Number(wage.toFixed(2));
    }

    const values = Object.values(found);
    const ours = values.reduce((total, wage) => total + wage, 0) / values.length;

    // The file has its own average, so a row that this program did not read, or read wrongly, shows here.
    if (!(Math.abs(ours - average) < 1)) {
      throw new Error(`The average of ${year} is ${average} in the file, and ${ours} in ${values.length} provinces`);
    }

    wages.set(year, found);
  }

  return wages;
}

// The years in the title of a file: "Tahun 2026", or "Tahun 2018 sampai dengan Tahun 2022".
function yearsOf(title) {
  const years = [...title.matchAll(/20\d\d/g)].map(([year]) => Number(year));

  return Array.from({ length: years.at(-1) - years[0] + 1 }, (_, index) => String(years[0] + index));
}

// All files together, as rows of the CSV. `files` has the title and the wages of each, and a newer file has the
// corrections of an older one. `saved` has the rows of the last time: a number there never disappears.
export function mergeFiles(files, provinces, saved) {
  const wages = new Map();

  for (const { title, wages: found } of files) {
    if (String([...found.keys()].sort()) !== String(yearsOf(title))) {
      throw new Error(`"${title}" has the wages of ${[...found.keys()].join(', ')}`);
    }

    for (const [year, byProvince] of found) {
      wages.set(year, { ...wages.get(year), ...byProvince });
    }
  }

  const years = [...wages.keys()].sort();
  const rows = years.map((year) => ({ year, ...wages.get(year) }));
  const missing = provinces.filter(({ code }) => !rows.at(-1)?.[code]);

  if (missing.length) {
    throw new Error(`${years.at(-1)} has no wage for ${missing.map(({ name }) => name).join(', ')}`);
  }

  if (years.some((year, index) => Number(year) !== Number(years[0]) + index)) {
    throw new Error(`A year is missing: ${years.join(', ')}`);
  }

  for (const { year, ...old } of saved) {
    const lost = Object.keys(old).filter((code) => old[code] && !wages.get(year)?.[code]);

    if (lost.length) {
      throw new Error(`The files no longer have the wages of ${year} for ${lost.join(', ')}`);
    }
  }

  return rows;
}

async function download(url) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return response;
    } catch (error) {
      if (attempt === 4) {
        throw new Error(`${url}: ${error.message}`, { cause: error });
      }

      await wait(attempt * 5000);
    }
  }
}

async function main() {
  const provinces = parseCsv(await readFile(`${DATA}provinces.csv`, 'utf8'));
  const codes = new Map([...provinces.map(({ code, name }) => [name, code]), ...Object.entries(NAMES_THERE)]);
  const saved = parseCsv(await readFile(FILE, 'utf8'));
  const { data: list } = await (await download(LIST)).json();
  const files = [];

  if (list.total > list.data.length) {
    throw new Error(`The list has ${list.total} files, and only ${list.data.length} arrived`);
  }

  for (const { judul, file } of list.data.toSorted((a, b) => a.id - b.id)) {
    const title = judul.trim();

    if (TITLE.test(title)) {
      try {
        const bytes = new Uint8Array(await (await download(file)).arrayBuffer());

        files.push({ title, wages: readWages(readSheet(bytes), codes) });
      } catch (error) {
        throw new Error(`${title}: ${error.message}`, { cause: error });
      }
    }
  }

  const rows = mergeFiles(files, provinces, saved);
  const newest = Number(rows.at(-1).year);
  const today = new Date(Date.now() + 7 * 3_600_000);

  await writeFile(
    FILE,
    toCsv(
      ['year', ...provinces.map(({ code }) => code)],
      rows.map((row) => [row.year, ...provinces.map(({ code }) => row[code])]),
    ),
  );
  console.log(`Newest year: ${newest}, from ${files.length} files`);

  // The numbers above are good, so the workflow saves them also when this fails.
  if (newest < today.getUTCFullYear() && today.getUTCMonth() + 1 >= LATE_MONTH) {
    throw new Error(`The ministry has no wages of ${today.getUTCFullYear()} yet`);
  }
}

if (import.meta.main) {
  await main();
}
