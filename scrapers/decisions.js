// The minimum wage of each city and regency (UMK), from the decisions of the governors, which are PDF files. For the
// provinces with a wage above 3,500,000 rupiah, a regulation of the Ministry of Manpower has all places (`isMinistry`).
// `node scrapers/decisions.js` reads the decisions in data/wages/decisions.json that do not have all their wages yet.
// `node scrapers/decisions.js --check` fails when a province with a decision of last year has none of this year.
import { readFile, writeFile } from 'node:fs/promises';
import { extractText } from 'unpdf';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { isRead } from '../src/lib/decisions.js';

const DATA = new URL('../data/', import.meta.url).pathname;
const FILE = `${DATA}wages/cities.csv`;
// No minimum wage of a month was ever higher.
const HIGHEST = 20_000_000;
// Two rows of Central Java have a point before the cents: Rp.2.335.126.00.
const ROW =
  /\b(Kabupaten|Kab\.|Kota)\s+([a-z][a-z\s.-]*?)\s*(?:Rp\.?\s*)?(\d{1,2}\.\d{3}\.\d{3})(?:[.,](\d{2}))?(?!\d|[.,]\d)/gi;

// A row of the regulation, with or without a wage, and what can follow it: the next row, an amount, words of the cell for
// places without a wage, the signature, or the address at the end of a page.
const NAMED = /\d\s+((?:Kabupaten|Kota)\s+[a-z][a-z\s.-]*?)(?=\s+(?:\d|Rp|Tidak|sehingga|UMP|MENTERI)|\s*jdih)/gi;

const lettersOf = (text) =>
  text
    .toLowerCase()
    .replace('kep. ', 'kepulauan ')
    .replace(/[^a-z]/g, '');
const withoutSpaces = (text) => text.toLowerCase().replace(/\s/g, '');

// Returns code -> wage. `regencies` has all of the province, and `ump` is the wage of the province in that year.
export function readDecision(text, { year, number, ump, without, unknown = [], isMinistry }, regencies) {
  // The text can also name older decisions, so only the heading counts: "NOMOR 703 TAHUN 2025 TENTANG UPAH MINIMUM ...
  // TAHUN 2026 GUBERNUR BANTEN, Menimbang".
  const [, ourNumber, title] = withoutSpaces(text).match(/nomor:?(.*?)tentang(.*?)menimbang/) ?? [];

  // The regulation is about a subsidy for lower wages. The year is above its table.
  const isRight = isMinistry
    ? title?.includes('subsidigaji')
    : title?.includes('upahminimum') && title.includes(`tahun${year}`);

  if (ourNumber !== withoutSpaces(number) || !isRight) {
    throw new Error(`This is not decision ${number} about ${year}`);
  }

  const codes = new Map(regencies.map(({ code, region }) => [lettersOf(region), code]));
  const wages = new Map();

  for (const { index, 0: row, 1: kind, 2: name, 3: rupiah, 4: cents = '0' } of text.matchAll(ROW)) {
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
      wages.set(code, Number(`${rupiah.replaceAll('.', '')}.${cents}`));
    }
  }

  const named = new Set([...text.matchAll(NAMED)].map(([, name]) => codes.get(lettersOf(name))));
  const isWrong = ({ code }) =>
    wages.has(code) === [...without, ...unknown].includes(code) ||
    (isMinistry && named.has(code) === unknown.includes(code));
  const wrong = regencies.filter(isWrong);

  if (wrong.length) {
    throw new Error(
      `In the table or not, against "without" and "unknown": ${wrong.map(({ name }) => name).join(', ')}`,
    );
  }

  for (const [code, wage] of wages) {
    // The wage of a city can be the same as the one of its province, but not lower.
    if (!(wage >= ump) || wage > HIGHEST) {
      throw new Error(`Unexpected wage ${wage} for ${code}, with ${ump} in the province`);
    }
  }

  return wages;
}

// The provinces that had a decision about an earlier year, and have none about this year.
export function withoutDecision(decisions, year) {
  const earlier = new Set(decisions.filter((decision) => decision.year < year).map(({ province }) => province));
  const now = decisions.filter((decision) => decision.year === year).map(({ province }) => province);

  return [...earlier].filter((province) => !now.includes(province));
}

async function main() {
  const decisions = JSON.parse(await readFile(`${DATA}wages/decisions.json`, 'utf8'));
  const load = async (file) => parseCsv(await readFile(`${DATA}${file}.csv`, 'utf8'));
  const provinces = new Map((await load('provinces')).map(({ code, name }) => [code, name]));

  if (process.argv.includes('--check')) {
    const year = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
    const missing = withoutDecision(decisions, year).map((code) => provinces.get(code));

    if (missing.length) {
      throw new Error(`Add the decisions about ${year} to data/wages/decisions.json: ${missing.join(', ')}`);
    }

    return;
  }

  const regencies = await load('regencies');
  let rows = await load('wages/cities');
  const texts = new Map();

  for (const decision of decisions) {
    const { province, year, number, url } = decision;
    const isOfProvince = (row) => Number(row.year) === year && row.code.startsWith(`${province}.`);

    if (isRead(decision, rows, regencies)) {
      continue;
    }

    const title = `${provinces.get(province)} ${year}`;

    if (!texts.has(url)) {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000), redirect: 'error' });

      if (!response.ok) {
        throw new Error(`${title}: HTTP ${response.status}`);
      }

      texts.set(url, (await extractText(new Uint8Array(await response.arrayBuffer()), { mergePages: true })).text);
    }

    const text = texts.get(url);

    if (!text.trim()) {
      console.error(`${title}: a scan without text. Type its rows into data/wages/cities.csv by hand.`);
      process.exitCode = 1;
      continue;
    }

    const wages = readDecision(
      text,
      decision,
      regencies.filter((regency) => regency.province_code === province),
    );

    // Also the rows of an older decision, or of one that was not complete.
    rows = rows.filter((row) => !isOfProvince(row));
    rows.push(...[...wages].map(([code, wage]) => ({ year: String(year), code, wage, decision: number })));
    rows.sort((a, b) => a.year - b.year || a.code.localeCompare(b.code));
    await writeFile(
      FILE,
      toCsv(
        ['year', 'code', 'wage', 'decision'],
        rows.map((row) => [row.year, row.code, row.wage, row.decision]),
      ),
    );
    console.log(`${title}: ${wages.size} wages`);
  }
}

if (import.meta.main) {
  await main();
}
