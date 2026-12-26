// The minimum wage of each province (UMP) by year, from the Excel files of the Ministry of Manpower.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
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
// The ministry had published the wages of the year before this month in every year but one.
const LAST_MONTH = 2;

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
    const year = String(value).match(/^(?:Tahun )?(20\d\d)\*?$/)?.[1];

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
  const column = header.find(([, value]) => /^(UMP|Upah Minimum)/.test(value))?.[0];

  if (!year || !column) {
    throw new Error('No year or no column with the wages');
  }

  return [[column, year]];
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
  const { data } = await (await download(LIST)).json();
  // A newer file has the corrections of an older one.
  const files = data.data.filter(({ judul }) => TITLE.test(judul.trim())).sort((a, b) => a.id - b.id);
  const wages = new Map();

  for (const { judul, file } of files) {
    try {
      const bytes = new Uint8Array(await (await download(file)).arrayBuffer());

      for (const [year, found] of readWages(readSheet(bytes), codes)) {
        wages.set(year, { ...wages.get(year), ...found });
      }
    } catch (error) {
      throw new Error(`${judul.trim()}: ${error.message}`, { cause: error });
    }
  }

  const years = [...wages.keys()].sort();
  const newest = wages.get(years.at(-1)) ?? {};
  const missing = provinces.filter(({ code }) => !(code in newest));
  const today = new Date(Date.now() + 7 * 3_600_000);

  if (missing.length) {
    throw new Error(`${years.at(-1)} has no wage for ${missing.map(({ name }) => name).join(', ')}`);
  }

  await mkdir(dirname(FILE), { recursive: true });
  await writeFile(
    FILE,
    toCsv(
      ['year', ...provinces.map(({ code }) => code)],
      years.map((year) => [year, ...provinces.map(({ code }) => wages.get(year)[code])]),
    ),
  );
  console.log(`Newest year: ${years.at(-1)}, from ${files.length} files`);

  if (today.getUTCMonth() + 1 >= LAST_MONTH && Number(years.at(-1)) < today.getUTCFullYear()) {
    throw new Error(`The ministry has no wages of ${today.getUTCFullYear()} yet`);
  }
}

if (import.meta.main) {
  await main();
}
