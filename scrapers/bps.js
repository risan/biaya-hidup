// Inflation in 150 cities and regencies, and in all provinces, from Statistics Indonesia (BPS).
import './browser.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { parseCsv } from '../src/lib/csv.js';
import { mergeDays, readDays, toCsv, wait } from './pihps.js';

const API = 'https://webapi.bps.go.id/v1/api';
const DATA = new URL('../data/inflation/', import.meta.url).pathname;
const PAUSE = 1000;
const MONTHS = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ');
// Prices never changed by more than this in Indonesia, so a larger number is a mistake in the table.
const MAX_PERCENT = 200;
// The first year of the tables with 150 cities and regencies.
const FIRST_YEAR = 2024;
const WHOLE_YEAR = { val: 13, label: 'Tahunan' };
// The last day of the month that the workflow runs.
const LAST_DAY = 10;
// The city that is now the capital of another country.
const LEFT_OUT = ['DILI'];

// The tables, with the column of places.csv that has their numbers for the places.
const tablesOf = (groups) => [
  { id: 1, title: 'Inflasi Bulanan (M-to-M)', file: 'monthly', places: 'monthly', since: 1979 },
  // Its last period is the whole year: the change in a year of December, for the years before table 2249.
  {
    id: 1,
    title: 'Inflasi Bulanan (M-to-M)',
    file: 'yearly',
    places: 'monthly',
    since: 1979,
    until: FIRST_YEAR - 1,
    isWholeYear: true,
  },
  { id: 2262, title: 'Inflasi Bulanan (M-to-M) 38 Provinsi (2022=100)', file: 'monthly', places: 'province' },
  { id: 2249, title: 'Inflasi Tahunan (Y-on-Y) 150 Kabupaten/Kota (2022=100)', file: 'yearly', places: 'yearly' },
  { id: 2263, title: 'Inflasi Tahunan (Y-on-Y) 38 Provinsi (2022=100)', file: 'yearly', places: 'province' },
  ...groups.map(({ id, table_id: table, source_name: part }) => ({
    id: Number(table),
    part,
    file: id,
    places: 'yearly',
  })),
];

// Returns month -> region code -> percent. `names` has the code and the name for each number of a place, because a
// changed number would mix two places. A table of one group also has the parts of that group, and `part` is the whole.
export function readTable(answer, names, { id, title, part, year, isWholeYear = false }) {
  const table = answer.var?.[0];
  const column = part ? answer.turvar.find(({ label }) => label.trim() === part) : answer.turvar?.[0];
  const time = answer.tahun?.[0];

  if (table?.val !== id || (title && table.label.trim() !== title) || !column || time?.label !== String(year)) {
    throw new Error(`Table ${id} is not "${title ?? part}" of ${year}, but "${table?.label}" of ${time?.label}`);
  }

  const months = new Map();

  for (const { val, label } of answer.vervar) {
    const place = names.get(String(val));

    if (LEFT_OUT.includes(label.trim())) {
      continue;
    }

    if (place?.name !== label.trim()) {
      throw new Error(`Place ${val} of table ${id} is "${label}", not "${place?.name}"`);
    }

    for (const { val: period, label: month } of answer.turtahun) {
      if ((period === WHOLE_YEAR.val) !== isWholeYear) {
        continue;
      }

      const percent = answer.datacontent[`${val}${id}${column.val}${time.val}${period}`];

      if (month !== (isWholeYear ? WHOLE_YEAR.label : MONTHS[period - 1])) {
        throw new Error(`Month ${period} of table ${id} is "${month}"`);
      }

      if (percent === undefined || percent === null) {
        continue;
      }

      if (!(Number.isFinite(percent) && Math.abs(percent) <= MAX_PERCENT)) {
        throw new Error(`Unexpected change ${percent} for ${label} in ${month} ${year}`);
      }

      const date = `${year}-${String(isWholeYear ? MONTHS.length : period).padStart(2, '0')}`;

      months.set(date, { ...months.get(date), [place.code]: percent });
    }
  }

  return months;
}

// The newest month when every table has it for each of its places, or null. BPS does not update its tables together, and
// a page shows a month from all of them. `tables` has the months and the region codes of each table.
export function completeMonth(tables) {
  const newest = tables.map(({ months }) => [...months.keys()].sort().at(-1));
  const isComplete = tables.every(({ months, codes }) => {
    const numbers = months.get(newest[0]) ?? {};

    return codes.every((code) => code in numbers);
  });

  return isComplete && new Set(newest).size === 1 ? newest[0] : null;
}

// Returns null when BPS has nothing there yet. The key is a part of the address, so no message has it.
export async function ask(path, name) {
  for (let attempt = 1; ; attempt += 1) {
    await wait(PAUSE);

    try {
      const response = await fetch(`${API}/${path}/key/${process.env.BPS_API_KEY}/`, {
        signal: AbortSignal.timeout(60_000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const answer = await response.json();

      if (answer.status !== 'OK') {
        throw new Error(`Status ${answer.status}`);
      }

      return answer['data-availability'] === 'available' ? answer : null;
    } catch (error) {
      if (attempt === 4) {
        throw new Error(`${name}: ${error.message}`, { cause: error });
      }

      await wait(attempt * 5000);
    }
  }
}

export const download = (id, year) =>
  ask(`list/model/data/lang/ind/domain/0000/var/${id}/th/${year - 1900}`, `Table ${id} of ${year}`);

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' } } });
  const now = new Date(Date.now() + 7 * 3_600_000);
  const thisYear = now.getUTCFullYear();
  const lastMonth = new Date(Date.UTC(thisYear, now.getUTCMonth() - 1)).toISOString().slice(0, 7);
  // In January, the newest month is December.
  const from = Number(values.from ?? thisYear - 1);
  const places = parseCsv(await readFile(`${DATA}places.csv`, 'utf8'));
  const groups = parseCsv(await readFile(`${DATA}groups.csv`, 'utf8'));
  const tables = [];

  if (!process.env.BPS_API_KEY) {
    throw new Error('BPS_API_KEY is empty');
  }

  for (const { file, places: list, since = FIRST_YEAR, until = thisYear, ...table } of tablesOf(groups)) {
    const names = new Map(
      places
        .filter((place) => place[`${list}_id`])
        .map((place) => [place[`${list}_id`], { code: place.code, name: place[`${list}_name`] }]),
    );
    let months = new Map();

    for (let year = Math.max(from, since); year <= until; year += 1) {
      const answer = await download(table.id, year);

      if (answer) {
        months = mergeDays(months, readTable(answer, names, { ...table, year }));
      }
    }

    tables.push({ file, months, codes: [...names.values()].map(({ code }) => code), isOld: until < thisYear });
  }

  const month = completeMonth(tables.filter(({ isOld }) => !isOld));

  if (now.getUTCDate() >= LAST_DAY && month !== lastMonth) {
    throw new Error(`Not every table has all numbers of ${lastMonth}`);
  }

  if (!month) {
    console.log('BPS has not updated every table yet. Nothing is saved.');

    return;
  }

  for (const [file, parts] of Map.groupBy(tables, (table) => table.file)) {
    const path = `${DATA}${['monthly', 'yearly'].includes(file) ? file : `groups/${file}`}.csv`;
    const found = parts.reduce((months, part) => mergeDays(months, part.months), new Map());

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, toCsv(mergeDays(await readDays(path), found)));
  }

  console.log(`Newest month: ${month}`);
}

if (import.meta.main) {
  await main();
}
