// The minimum wage of each city and regency (UMK), from the decisions of the governors, which are PDF files. For the
// provinces with a wage above 3,500,000 rupiah, a regulation of the Ministry of Manpower has all places (`isMinistry`).
// `node scrapers/decisions.js` reads the decisions in data/wages/decisions.json that do not have all their wages yet.
// `node scrapers/decisions.js --check` fails when a province with a decision of last year has none of this year.
import './browser.js';
import { readFile, writeFile } from 'node:fs/promises';
import { extractText } from 'unpdf';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { coverageOf, isWage } from '../src/lib/decisions.js';

const DATA = new URL('../data/', import.meta.url).pathname;
const FILE = `${DATA}wages/cities.csv`;
// Two rows of Central Java have a point before the cents: Rp.2.335.126.00.
const AMOUNT = String.raw`(\d{1,2}\.\d{3}\.\d{3})(?:[.,](\d{2}))?(?!\d|[.,]\d)`;
const ROW = new RegExp(String.raw`\b(Kabupaten|Kab\.|Kota)\s+([a-z][a-z\s.-]*?)\s*(?:Rp\.?\s*)?${AMOUNT}`, 'gi');

// A decision about one place: "Upah Minimum Kabupaten Mamuju Tahun 2027 sebesar Rp3.584.818,86".
const SENTENCE = new RegExp(
  String.raw`Upah\s+Minimum\s+((?:Kabupaten|Kota)\s+[a-z][a-z\s.-]*?)\s+Tahun\s+(20\d\d)\s+sebesar\s+Rp\.?\s*${AMOUNT}`,
  'i',
);

// The files of South Sulawesi have the end of an older number behind their own one, which only programs see.
const LEFTOVER = /(?:11)?\/iii\/tahun2023$/;

// A row of the regulation, with or without a wage, and what can follow it: the next row, an amount, words of the cell for
// places without a wage, the signature, or the address at the end of a page.
const NAMED = /\d\s+((?:Kabupaten|Kota)\s+[a-z][a-z\s.-]*?)(?=\s+(?:\d|Rp|Tidak|sehingga|UMP|MENTERI)|\s*jdih)/gi;

const lettersOf = (text) =>
  text
    .toLowerCase()
    .replace('kep. ', 'kepulauan ')
    .replace(/[^a-z]/g, '');
const withoutSpaces = (text) => text.toLowerCase().replace(/\s/g, '');

// Returns code -> wage, from one file. `regencies` has all of the province, and `ump` is the wage of the province in that
// year.
export function readDecision(text, { year, number, ump, without = [], unknown = [], isMinistry }, regencies) {
  // The text can also name older decisions, so only the heading counts: "NOMOR 703 TAHUN 2025 TENTANG UPAH MINIMUM ...
  // TAHUN 2026 GUBERNUR BANTEN, Menimbang".
  const [, ourNumber, title] = withoutSpaces(text).match(/nomor:?(.*?)tentang(.*?)menimbang/) ?? [];

  // The regulation is about a subsidy for lower wages. The year is above its table.
  const isRight = isMinistry
    ? title?.includes('subsidigaji')
    : title?.includes('upahminimum') && title.includes(`tahun${year}`);

  if (ourNumber?.replace(LEFTOVER, '') !== withoutSpaces(number) || !isRight) {
    throw new Error(`This is not decision ${number} about ${year}`);
  }

  const codes = new Map(regencies.map(({ code, region }) => [lettersOf(region), code]));
  const wages = new Map();
  const amountOf = (rupiah, cents = '0') => Number(`${rupiah.replaceAll('.', '')}.${cents}`);
  const [, onlyPlace, onlyYear, onlyRupiah, onlyCents] = text.match(SENTENCE) ?? [];

  if (onlyPlace) {
    const code = codes.get(lettersOf(onlyPlace));

    if (!code || Number(onlyYear) !== year) {
      throw new Error(`Unexpected place or year: ${onlyPlace} ${onlyYear}`);
    }

    wages.set(code, amountOf(onlyRupiah, onlyCents));
  }

  for (const { index, 0: row, 1: kind, 2: name, 3: rupiah, 4: cents } of onlyPlace ? [] : text.matchAll(ROW)) {
    // In the regulation, a wage has a second, rounded amount. An amount alone is the UMP, from a cell for many places.
    if (isMinistry && !/^\s*Rp/.test(text.slice(index + row.length))) {
      continue;
    }

    const code = codes.get(lettersOf(`${/^kota$/i.test(kind) ? 'kota' : 'kabupaten'}${name}`));

    // The table of Banten has the wages of two years. Only the first amount of a row is read.
    if (code && !wages.size) {
      const header = text
        .slice(0, index)
        .split(/kabupaten\s*\/\s*kota/i)
        .at(-1);
      const firstYear = header.match(/20\d\d/)?.[0];

      if (firstYear ? Number(firstYear) !== year : isMinistry) {
        throw new Error(`The first column has the wages of ${firstYear}, not of ${year}`);
      }
    }

    // After the table, some decisions have a longer one with the wages of single industries.
    if (code && !wages.has(code)) {
      wages.set(code, amountOf(rupiah, cents));
    }
  }

  if (!isMinistry && !wages.size) {
    throw new Error(`No wage found in decision ${number}`);
  }

  if (isMinistry) {
    const named = new Set([...text.matchAll(NAMED)].map(([, name]) => codes.get(lettersOf(name))));
    const wrong = [...without.filter((code) => !named.has(code)), ...unknown.filter((code) => named.has(code))];

    if (wrong.length) {
      throw new Error(`Named or not, against "without" and "unknown": ${wrong.join(', ')}`);
    }
  }

  for (const [code, wage] of wages) {
    // The wage of a city can be the same as the one of its province, but not lower.
    if (!(wage >= ump) || !isWage(wage)) {
      throw new Error(`Unexpected wage ${wage} for ${code}, with ${ump} in the province`);
    }
  }

  return wages;
}

// Puts the wages of all files of a decision together: [{ number, isMinistry, wages }] to code ->
// { wage, number }.
export function joinFiles(files, { without, unknown = [] }, regencies) {
  const joined = new Map();

  // The decision of a governor counts before the regulation of the ministry.
  for (const { number, wages } of files.toSorted((a, b) => Boolean(a.isMinistry) - Boolean(b.isMinistry))) {
    for (const [code, wage] of wages) {
      if (joined.has(code) && joined.get(code).wage !== wage) {
        throw new Error(`Two files have another wage for ${code}`);
      }

      if (!joined.has(code)) {
        joined.set(code, { wage, number });
      }
    }
  }

  const wrong = regencies.filter(({ code }) => joined.has(code) === [...without, ...unknown].includes(code));

  if (wrong.length) {
    throw new Error(
      `In the files or not, against "without" and "unknown": ${wrong.map(({ name }) => name).join(', ')}`,
    );
  }

  return joined;
}

// The provinces without a decision about the cities this year, although they had one before, or without any wage of this year.
// A city that had a wage last year must have one in that decision too.
// `ministry` has the rows of data/wages/provinces.csv.
export function withoutDecision(decisions, { ministry, cityRows, provinces, regencies }, year) {
  const codesOf = (list) => new Set(list.map(({ province }) => province));
  const aboutCities = decisions.filter((decision) => coverageOf(decision, cityRows, regencies).hasCities);
  const earlier = codesOf(aboutCities.filter((decision) => decision.year < year));
  const hadWage = (code) => cityRows.some((row) => row.code === code && Number(row.year) === year - 1);
  const now = codesOf(
    aboutCities.filter((decision) => decision.year === year && !(decision.unknown ?? []).some(hadWage)),
  );
  const all = codesOf(decisions.filter((decision) => decision.year === year));
  const wages = ministry.find((row) => Number(row.year) === year);

  return provinces.filter(({ code }) => (earlier.has(code) ? !now.has(code) : !all.has(code) && !wages?.[code]));
}

async function main() {
  const decisions = JSON.parse(await readFile(`${DATA}wages/decisions.json`, 'utf8'));
  const load = async (file) => parseCsv(await readFile(`${DATA}${file}.csv`, 'utf8'));
  const provinces = await load('provinces');
  const regencies = await load('regencies');
  let rows = await load('wages/cities');

  if (process.argv.includes('--check')) {
    const year = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
    const ministry = await load('wages/provinces');
    const missing = withoutDecision(decisions, { ministry, cityRows: rows, provinces, regencies }, year);

    if (missing.length) {
      throw new Error(
        `Add the decisions about ${year} to data/wages/decisions.json, of the cities, or of the province when its cities never had one: ${missing.map(({ name }) => name).join(', ')}`,
      );
    }

    return;
  }

  const names = new Map(provinces.map(({ code, name }) => [code, name]));
  const texts = new Map();

  async function textOf(url, title) {
    if (!texts.has(url)) {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000), redirect: 'error' });

      if (!response.ok) {
        throw new Error(`${title}: HTTP ${response.status}`);
      }

      texts.set(url, (await extractText(new Uint8Array(await response.arrayBuffer()), { mergePages: true })).text);
    }

    return texts.get(url);
  }

  for (const decision of decisions) {
    const { province, year } = decision;
    const isOfProvince = (row) => Number(row.year) === year && row.code.startsWith(`${province}.`);
    const ofProvince = regencies.filter((regency) => regency.province_code === province);
    const files = [];

    if (coverageOf(decision, rows, regencies).isComplete) {
      continue;
    }

    for (const file of decision.files) {
      // Rows that were typed from a scan or from news, or read before. News can also name only places without a wage.
      const known = rows.filter((row) => isOfProvince(row) && row.decision === file.number);

      if (known.length || file.paper || file.isNews) {
        files.push({ ...file, wages: new Map(known.map(({ code, wage }) => [code, Number(wage)])) });
        continue;
      }

      const title = `${names.get(province)} ${year}, ${file.number}`;
      const text = await textOf(file.url, title);

      if (text.trim()) {
        files.push({ ...file, wages: readDecision(text, { ...decision, ...file }, ofProvince) });
      } else {
        console.error(`${title}: a scan without text. Type its rows into data/wages/cities.csv by hand.`);
        process.exitCode = 1;
      }
    }

    if (files.length < decision.files.length) {
      continue;
    }

    const joined = joinFiles(files, decision, ofProvince);

    // Also the rows of an older decision, or of one that was not complete.
    rows = rows.filter((row) => !isOfProvince(row));
    rows.push(...[...joined].map(([code, { wage, number }]) => ({ year: String(year), code, wage, decision: number })));
    rows.sort((a, b) => a.year - b.year || a.code.localeCompare(b.code));
    await writeFile(
      FILE,
      toCsv(
        ['year', 'code', 'wage', 'decision'],
        rows.map((row) => [row.year, row.code, row.wage, row.decision]),
      ),
    );
    console.log(`${names.get(province)} ${year}: ${joined.size} wages`);
  }
}

if (import.meta.main) {
  await main();
}
