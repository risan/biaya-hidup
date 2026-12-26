// The minimum wage of each city and regency (UMK), from the decisions of the governors, which are PDF files.
// `node scrapers/decisions.js` reads the decisions in data/wages/decisions.json that have no wages yet.
// `node scrapers/decisions.js --check` fails when a province with a decision of last year has none of this year.
import { readFile, writeFile } from 'node:fs/promises';
import { extractText } from 'unpdf';
import { parseCsv, toCsv } from '../src/lib/csv.js';

const DATA = new URL('../data/', import.meta.url).pathname;
const FILE = `${DATA}wages/cities.csv`;
// No minimum wage of a month was ever higher.
const HIGHEST = 20_000_000;
// Two rows of Central Java have a point before the cents: Rp.2.335.126.00.
const ROW =
  /\b(Kabupaten|Kab\.|Kota)\s+([a-z][a-z\s.-]*?)\s*(?:Rp\.?\s*)?(\d{1,2}\.\d{3}\.\d{3})(?:[.,](\d{2}))?(?!\d|[.,]\d)/gi;

const lettersOf = (text) => text.toLowerCase().replace(/[^a-z]/g, '');
const withoutSpaces = (text) => text.toLowerCase().replace(/\s/g, '');

// Returns code -> wage. `regencies` has all of the province, and `lowest` is the wage of the province, when it is known.
export function readDecision(text, { year, number, without }, regencies, lowest = 0) {
  const flat = withoutSpaces(text);

  // Some decisions write the number as "NOMOR : 703 TAHUN 2025".
  if (!flat.includes(withoutSpaces(number)) || !flat.includes(`tahun${year}`)) {
    throw new Error(`This is not decision ${number} about ${year}`);
  }

  const codes = new Map(regencies.map(({ code, region }) => [lettersOf(region), code]));
  const wages = new Map();

  for (const [, kind, name, rupiah, cents = '0'] of text.matchAll(ROW)) {
    const code = codes.get(lettersOf(`${/^kota$/i.test(kind) ? 'kota' : 'kabupaten'}${name}`));

    // After the table, some decisions have a longer one with the wages of single industries.
    if (code && !wages.has(code)) {
      wages.set(code, Number(`${rupiah.replaceAll('.', '')}.${cents}`));
    }
  }

  const wrong = regencies.filter(({ code }) => wages.has(code) === without.includes(code));

  if (wrong.length) {
    throw new Error(`In the table or not, against "without": ${wrong.map(({ name }) => name).join(', ')}`);
  }

  for (const { code, name } of regencies.filter((regency) => wages.has(regency.code))) {
    // By law, the wage of a city is higher than the one of its province.
    if (wages.get(code) <= lowest || wages.get(code) > HIGHEST) {
      throw new Error(`Unexpected wage ${wages.get(code)} for ${name}, with ${lowest} in the province`);
    }
  }

  return wages;
}

// The provinces that had a decision about the year before, and have none about this year.
export function withoutDecision(decisions, year) {
  const provincesOf = (wanted) =>
    decisions.filter((decision) => decision.year === wanted).map(({ province }) => province);

  return [...new Set(provincesOf(year - 1))].filter((province) => !provincesOf(year).includes(province));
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
  const provinceWages = new Map((await load('wages/provinces')).map((row) => [Number(row.year), row]));
  const rows = (await load('wages/cities')).map(({ year, code, wage }) => [Number(year), code, Number(wage)]);
  const isSaved = ({ province, year }) =>
    rows.some(([saved, code]) => saved === year && code.startsWith(`${province}.`));

  for (const decision of decisions.filter((item) => !isSaved(item))) {
    const { province, year, url } = decision;
    const title = `${provinces.get(province)} ${year}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(120_000), redirect: 'error' });

    if (!response.ok) {
      throw new Error(`${title}: HTTP ${response.status}`);
    }

    const { text } = await extractText(new Uint8Array(await response.arrayBuffer()), { mergePages: true });
    const wages = readDecision(
      text,
      decision,
      regencies.filter((regency) => regency.province_code === province),
      Number(provinceWages.get(year)?.[province]) || 0,
    );

    rows.push(...[...wages].map(([code, wage]) => [year, code, wage]));
    console.log(`${title}: ${wages.size} wages`);
  }

  rows.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
  await writeFile(FILE, toCsv(['year', 'code', 'wage'], rows));
}

if (import.meta.main) {
  await main();
}
