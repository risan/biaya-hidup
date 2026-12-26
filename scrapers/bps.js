// Inflation in 150 cities and regencies, and in all provinces, from Statistics Indonesia (BPS).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { parseCsv } from '../src/lib/csv.js';
import { mergeDays, readDays, toCsv, wait } from './pihps.js';

const API = 'https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/0000';
const DATA = new URL('../data/inflation/', import.meta.url).pathname;
const PAUSE = 1000;
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus'].concat([
  'September',
  'Oktober',
  'November',
  'Desember',
]);
// Prices never changed by more than this in Indonesia, so a larger number is a mistake in the table.
const MAX_PERCENT = 200;
// The first year of the city lists: 1979 for the changes by month, and 2024 for the changes in a year.
const FIRST_YEAR = 2024;
// The city that is now the capital of another country.
const LEFT_OUT = ['DILI'];

const simple = (text) => text.toLowerCase().replace(/[^a-z]/g, '');

// The tables, with the column of places.csv that has their numbers for the places.
const tablesOf = (groups) => [
  { id: 1, title: 'Inflasi Bulanan (M-to-M)', file: 'monthly', places: 'monthly', since: 1979 },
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
export function readTable(answer, names, { id, title, part, year }) {
  const table = answer.var?.[0];
  const column = part ? answer.turvar.find(({ label }) => simple(label) === simple(part)) : answer.turvar?.[0];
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

    // The last period is the whole year.
    for (const { val: period, label: month } of answer.turtahun.filter(({ val: number }) => number <= MONTHS.length)) {
      const percent = answer.datacontent[`${val}${id}${column.val}${time.val}${period}`];

      if (month !== MONTHS[period - 1]) {
        throw new Error(`Month ${period} of table ${id} is "${month}"`);
      }

      if (percent === undefined || percent === null) {
        continue;
      }

      if (!(Number.isFinite(percent) && Math.abs(percent) <= MAX_PERCENT)) {
        throw new Error(`Unexpected change ${percent} for ${label} in ${month} ${year}`);
      }

      const date = `${year}-${String(period).padStart(2, '0')}`;

      months.set(date, { ...months.get(date), [place.code]: percent });
    }
  }

  return months;
}

// Returns null when the table has nothing for that year yet. The key is a part of the address, so no message has it.
async function download(id, year) {
  for (let attempt = 1; ; attempt += 1) {
    await wait(PAUSE);

    try {
      const response = await fetch(`${API}/var/${id}/th/${year - 1900}/key/${process.env.BPS_API_KEY}/`, {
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
        throw new Error(`Table ${id} of ${year}: ${error.message}`, { cause: error });
      }

      await wait(attempt * 5000);
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' } } });
  const thisYear = new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();
  // In January, the newest month is December.
  const from = Number(values.from ?? thisYear - 1);
  const places = parseCsv(await readFile(`${DATA}places.csv`, 'utf8'));
  const groups = parseCsv(await readFile(`${DATA}groups.csv`, 'utf8'));
  const found = new Map();

  if (!process.env.BPS_API_KEY) {
    throw new Error('BPS_API_KEY is empty');
  }

  for (const { file, places: list, since = FIRST_YEAR, ...table } of tablesOf(groups)) {
    const names = new Map(
      places
        .filter((place) => place[`${list}_id`])
        .map((place) => [place[`${list}_id`], { code: place.code, name: place[`${list}_name`] }]),
    );

    for (let year = Math.max(from, since); year <= thisYear; year += 1) {
      const answer = await download(table.id, year);

      if (answer) {
        found.set(file, mergeDays(found.get(file) ?? new Map(), readTable(answer, names, { ...table, year })));
      }
    }
  }

  // All files together, or none: a page shows a month from every file.
  for (const { file } of tablesOf(groups)) {
    if (!found.get(file)?.size) {
      throw new Error(`No numbers for ${file}`);
    }
  }

  for (const [file, months] of found) {
    const path = `${DATA}${['monthly', 'yearly'].includes(file) ? file : `groups/${file}`}.csv`;

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, toCsv(mergeDays(await readDays(path), months)));
    console.log(`${file}: ${[...months.keys()].sort().at(-1)}`);
  }
}

if (import.meta.main) {
  await main();
}
