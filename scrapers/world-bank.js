// The share of people in Indonesia below the three poverty lines of the World Bank, in percent. It uses the household
// survey of BPS too, but the same lines for all countries.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { wait } from './pihps.js';

const API = 'https://api.worldbank.org/pip/v1/pip?country=IDN&year=all&ppp_version=2021&format=json&povline=';
const FILE = new URL('../data/income/world-bank.csv', import.meta.url).pathname;
// In dollars of 2021 with the same buying power, per person per day.
const LINES = [3, 4.2, 8.3];
// According to the World Bank, the years before cannot be compared with these.
const SINCE = 2015;
const LARGEST_JUMP = 2;
// The numbers of 2025 came in September 2026.
const MAX_YEARS_LATE = 2;

// `answers` has the rows of the World Bank for each line, in the order of LINES.
export function readShares(answers) {
  const [first, ...others] = answers.map((rows, index) =>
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
  const shares = first.map(({ year, share }, index) => [year, share, ...others.map((rows) => rows[index]?.share)]);

  shares.forEach(([year, ...values], index) => {
    const before = shares[index - 1];

    if (year !== SINCE + index || others.some((rows) => rows[index]?.year !== year)) {
      throw new Error(`The years do not follow each other: ${shares.map(([item]) => item).join(', ')}`);
    }

    if (values.some((value, line) => value < values[line - 1])) {
      throw new Error(`A higher line has fewer people below it in ${year}`);
    }

    if (
      before &&
      values.some((value, line) => Math.max(value / before[line + 1], before[line + 1] / value) > LARGEST_JUMP)
    ) {
      throw new Error(`The shares of ${year} are twice as high or low as the year before`);
    }
  });

  return shares;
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
  const newest = shares.at(-1)?.[0];
  const saved = parseCsv(await readFile(FILE, 'utf8')).at(-1).year;

  if (!(newest >= saved)) {
    throw new Error(`The newest year is ${newest}, and we have ${saved}`);
  }

  await writeFile(FILE, toCsv(['year', ...LINES.map((line) => `usd_${line.toFixed(2)}`)], shares));
  console.log(`World Bank ${newest}`);

  if (newest < new Date().getUTCFullYear() - MAX_YEARS_LATE) {
    throw new Error(`The World Bank has nothing newer than ${newest}`);
  }
}

if (import.meta.main) {
  await main();
}
