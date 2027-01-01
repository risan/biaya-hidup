// The share of people in Indonesia below the three poverty lines of the World Bank, in percent. It uses the household
// survey of BPS too, but the same lines for all countries.
import './browser.js';
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { wait } from './pihps.js';

const API = 'https://api.worldbank.org/pip/v1/pip?country=IDN&year=all&ppp_version=2021&format=json&povline=';
const FILE = new URL('../data/income/world-bank.csv', import.meta.url).pathname;
// In dollars of 2021 with the same buying power, per person per day.
const LINES = [3, 4.2, 8.3];
// According to the World Bank, the years before cannot be compared with these.
const SINCE = 2015;
// In percentage points. The largest real step from one year to the next is 4.71.
const LARGEST_STEP = 8;
const LARGEST_CORRECTION = 3;
// The numbers of 2025 came in September 2026.
const MAX_YEARS_LATE = 2;

// `answers` has the rows of the World Bank for each line, in the order of LINES.
export function readShares(answers) {
  const lines = answers.map((rows, index) =>
    rows
      .filter((row) => row.reporting_year >= SINCE)
      .toSorted((a, b) => a.reporting_year - b.reporting_year)
      .map((row) => {
        if (
          row.country_code !== 'IDN' ||
          row.reporting_level !== 'national' ||
          row.poverty_line !== LINES[index] ||
          row.is_interpolated ||
          !(row.headcount > 0 && row.headcount < 1)
        ) {
          throw new Error(`Unexpected row of ${row.reporting_year} for the line of ${LINES[index]}`);
        }

        return { year: row.reporting_year, share: Number((row.headcount * 100).toFixed(2)) };
      }),
  );
  const count = Math.max(...lines.map((rows) => rows.length));
  const shares = Array.from({ length: count }, (_, index) => [
    SINCE + index,
    ...lines.map((rows) => rows[index]?.share),
  ]);

  shares.forEach(([year, ...values], index) => {
    if (lines.some((rows) => rows[index]?.year !== year)) {
      throw new Error(`Not each line has a share for ${year}`);
    }

    if (values.some((value, line) => value < values[line - 1])) {
      throw new Error(`A higher line has fewer people below it in ${year}`);
    }
  });

  return shares;
}

// `saved` and `shares` have rows of a year and its shares. A share that somebody corrected by hand in the file passes.
export function checkChanges(saved, shares, thisYear) {
  const known = new Map(saved.map(([year, ...values]) => [year, values]));
  const newest = shares.at(-1)?.[0] ?? 0;

  if (newest < Math.max(...known.keys())) {
    throw new Error(`The newest year is ${newest}, and we have ${Math.max(...known.keys())}`);
  }

  shares.forEach(([year, ...values], index) => {
    values.forEach((value, line) => {
      const old = known.get(year)?.[line];
      const before = shares[index - 1]?.[line + 1];

      if (value === old) {
        return;
      }

      if (Math.abs(value - old) > LARGEST_CORRECTION || Math.abs(value - before) > LARGEST_STEP) {
        throw new Error(
          `${year} has ${value}% for the line of ${LINES[line]}. We had ${old}, and the year before has ${before}. When it is right, add it by hand`,
        );
      }
    });
  });

  if (newest < thisYear - MAX_YEARS_LATE) {
    throw new Error(`The World Bank has nothing newer than ${newest}`);
  }
}

async function download(line) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(`${API}${line}`, { signal: AbortSignal.timeout(60_000) });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      if (attempt === 4) {
        throw error;
      }

      await wait(attempt * 5000);
    }
  }
}

async function main() {
  const answers = [];

  for (const line of LINES) {
    answers.push(await download(line));
  }

  const shares = readShares(answers);
  const saved = parseCsv(await readFile(FILE, 'utf8')).map((row) => Object.values(row).map(Number));

  checkChanges(saved, shares, new Date().getUTCFullYear());
  await writeFile(FILE, toCsv(['year', ...LINES.map((line) => `usd_${line.toFixed(2)}`)], shares));
  console.log(`World Bank ${shares.at(-1)[0]}`);
}

if (import.meta.main) {
  await main();
}
