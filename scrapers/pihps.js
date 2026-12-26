// Daily retail prices of 21 foods in the traditional markets that Bank Indonesia surveys (PIHPS).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { parseCsv } from '../src/lib/csv.js';

const API = 'https://www.bi.go.id/hargapangan/WebSite/TabelHarga/GetGridDataKomoditas';
const DATA = new URL('../data/', import.meta.url).pathname;
const DAY = 86_400_000;
// One year for all cities takes the server more than 40 seconds; three months take 3.
const MAX_DAYS = 92;
const PAUSE = 1000;
// The official average of all cities, which can jump when only a few cities report.
const NATIONAL = 'official';
const TRADITIONAL_MARKETS = 1;
// A province and a city of the end of 2021.
const TEST_ROW = 'Dum';

export const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
const cityKey = (province, name) => `${province}|${name}`;
export const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

export function splitRange(from, to, maxDays = MAX_DAYS) {
  const ranges = [];

  for (let start = Date.parse(from); start <= Date.parse(to);) {
    // A range stays in one year, because each year has its own file.
    const newYear = Date.UTC(new Date(start).getUTCFullYear() + 1, 0, 1);
    const end = Math.min(start + (maxDays - 1) * DAY, newYear - DAY, Date.parse(to));

    ranges.push([isoDay(start), isoDay(end)]);
    start = end + DAY;
  }

  return ranges;
}

function price(text, place) {
  if (text === '-' || text === '' || text === null || text === undefined) {
    return null;
  }

  if (!/^\d{1,3}(,\d{3})*$/.test(text)) {
    throw new Error(`Unexpected price ${text} for ${place}`);
  }

  // The server sends 0 for a city without a price. Wrong prices stay as they are; the site leaves them out.
  return Number(text.replaceAll(',', '')) || null;
}

// Returns day -> column -> price. `codes` has the region code of each city, by cityKey.
export function readTable(rows, codes) {
  const days = new Map();
  let province;

  for (const row of rows) {
    const name = row.name.trim();
    let column;

    if (name === TEST_ROW) {
      continue;
    }

    if (row.level === 0) {
      column = NATIONAL;
    } else if (row.level === 1) {
      province = name;
      continue;
    } else {
      column = codes.get(cityKey(province, name));
    }

    if (!column) {
      throw new Error(`Unknown city ${name} in ${province}`);
    }

    for (const [key, text] of Object.entries(row)) {
      const date = key.match(/^(\d\d)\/(\d\d)\/(\d{4})$/);
      const value = date && price(text, `${name} on ${key}`);

      if (value) {
        const day = `${date[3]}-${date[2]}-${date[1]}`;

        days.set(day, { ...days.get(day), [column]: value });
      }
    }
  }

  return days;
}

export function toCsv(days) {
  const columns = [...new Set([...days.values()].flatMap(Object.keys))].sort((a, b) =>
    a === NATIONAL ? -1 : b === NATIONAL ? 1 : a.localeCompare(b),
  );
  const lines = [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, prices]) => [day, ...columns.map((column) => prices[column] ?? '')].join(','));

  return `${['date', ...columns].join(',')}\n${lines.join('\n')}\n`;
}

// Late reports and corrections of the source win, but a price that disappears there stays here.
export function mergeDays(saved, found) {
  const days = new Map(saved);

  for (const [day, prices] of found) {
    days.set(day, { ...days.get(day), ...prices });
  }

  return days;
}

export async function readDays(path) {
  const text = await readFile(path, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') {
      return '';
    }

    throw error;
  });

  return new Map(
    text
      ? parseCsv(text).map(({ date, ...prices }) => [
          date,
          Object.fromEntries(
            Object.entries(prices)
              .filter(([, value]) => value)
              .map(([column, value]) => [column, Number(value)]),
          ),
        ])
      : [],
  );
}

async function download(food, from, to) {
  const query = new URLSearchParams({
    price_type_id: TRADITIONAL_MARKETS,
    comcat_id: food,
    province_id: '',
    regency_id: '',
    showKota: 'true',
    showPasar: 'false',
    tipe_laporan: 1,
    start_date: from,
    end_date: to,
  });

  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(60_000) });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const { data } = await response.json();

      if (!Array.isArray(data)) {
        throw new Error('No table in the answer');
      }

      return data;
    } catch (error) {
      if (attempt === 4) {
        throw new Error(`${food} ${from}: ${error.message}`, { cause: error });
      }

      await wait(attempt * 5000);
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' } } });
  const to = values.to ?? isoDay(Date.now() + 7 * 3_600_000);
  // Cities can report some days late, and the source then fills in the old days.
  const from = values.from ?? isoDay(Date.parse(to) - 14 * DAY);
  const foods = parseCsv(await readFile(`${DATA}foods.csv`, 'utf8'));
  const cities = parseCsv(await readFile(`${DATA}cities.csv`, 'utf8'));
  const codes = new Map(cities.map((city) => [cityKey(city.source_province, city.source_name), city.code]));

  let newest = '';

  const ranges = splitRange(from, to);

  if (!ranges.length) {
    throw new Error(`No days between ${from} and ${to}`);
  }

  for (const [start, end] of ranges) {
    let count = 0;

    for (const food of foods) {
      const found = readTable(await download(food.source_id, start, end), codes);

      if (found.size) {
        const path = `${DATA}retail/${food.id}/${start.slice(0, 4)}.csv`;

        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, toCsv(mergeDays(await readDays(path), found)));
        count += found.size;
        newest = [newest, ...found.keys()].sort().at(-1);
      }

      await wait(PAUSE);
    }

    console.log(`${start} to ${end}: ${count} days of prices`);
  }

  // The longest holiday is shorter, so the source has changed or stopped.
  if (!values.from && !newest) {
    throw new Error(`No prices since ${from}`);
  }

  console.log(`Newest prices: ${newest || 'none'}`);
}

if (import.meta.main) {
  await main();
}
