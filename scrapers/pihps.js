// Daily retail prices of 21 foods in the traditional markets that Bank Indonesia surveys (PIHPS). Bank Indonesia refuses
// GitHub, so the container at home saves its answers in data/retail/source (home-fetcher/README.md), and this reads them.
// With --from, it downloads the days itself, which only works from a home connection.
import './browser.js';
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
// In days. Since 2017, no holiday was longer than 7, so then the container at home or the source has stopped.
const MAX_AGE = 10;
// The official average of all cities, which can jump when only a few cities report.
const NATIONAL = 'official';
const TRADITIONAL_MARKETS = 1;
// A province and a city of the end of 2021.
const TEST_ROW = 'Dum';

export const isoDay = (time) => new Date(time).toISOString().slice(0, 10);
const cityKey = (province, name) => `${province}|${name}`;
export const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

export function splitRange(from, to) {
  const ranges = [];

  for (let start = Date.parse(from); start <= Date.parse(to);) {
    // A range stays in one year, because each year has its own file.
    const newYear = Date.UTC(new Date(start).getUTCFullYear() + 1, 0, 1);
    const end = Math.min(start + (MAX_DAYS - 1) * DAY, newYear - DAY, Date.parse(to));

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

        if (Number.isNaN(Date.parse(day)) || isoDay(Date.parse(day)) !== day) {
          throw new Error(`Unexpected date ${key}`);
        }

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

// The last day on which every food has prices. The container at home starts its next download two weeks before it, so this
// must be in the same commit as the prices.
const SAVED = `${DATA}retail/saved.txt`;
const readSaved = async (food) => JSON.parse(await readFile(`${DATA}retail/source/${food}.json`, 'utf8')).data;

// Saves the prices of a food, each year in its own file. Returns the newest day.
async function save(id, days) {
  for (const [year, found] of Map.groupBy(days, ([day]) => day.slice(0, 4))) {
    const path = `${DATA}retail/${id}/${year}.csv`;

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, toCsv(mergeDays(await readDays(path), found)));
  }

  return [...days.keys()].sort().at(-1) ?? '';
}

// `days` has the newest day of each food.
export function lastDay(days, today) {
  const last = days.toSorted()[0];
  const future = days.find((day) => day > today);

  if (future) {
    throw new Error(`Prices of ${future}, which is after today`);
  }

  if (!last || Date.parse(today) - Date.parse(last) > MAX_AGE * DAY) {
    throw new Error(
      `A food has no new prices since ${last || 'the start'}. Check the container at home: home-fetcher/README.md.`,
    );
  }

  return last;
}

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' } } });
  const today = isoDay(Date.now() + 7 * 3_600_000);
  const foods = parseCsv(await readFile(`${DATA}foods.csv`, 'utf8'));
  const cities = parseCsv(await readFile(`${DATA}cities.csv`, 'utf8'));
  const codes = new Map(cities.map((city) => [cityKey(city.source_province, city.source_name), city.code]));

  if (values.from || values.to) {
    const to = values.to ?? today;
    const from = values.from ?? isoDay(Date.parse(to) - 14 * DAY);
    const newest = [];

    for (const [start, end] of splitRange(from, to)) {
      for (const food of foods) {
        newest.push(await save(food.id, readTable(await download(food.source_id, start, end), codes)));
        await wait(PAUSE);
      }

      console.log(`${start} to ${end}`);
    }

    if (!newest.some(Boolean)) {
      throw new Error(`No prices from ${from} to ${to}`);
    }

    return;
  }

  // First all files, so that a bad one changes nothing.
  const tables = await Promise.all(
    foods.map(async (food) => [food.id, readTable(await readSaved(food.source_id), codes)]),
  );
  const last = lastDay(
    tables.map(([, days]) => [...days.keys()].sort().at(-1) ?? ''),
    today,
  );

  for (const [id, days] of tables) {
    await save(id, days);
  }

  await writeFile(SAVED, `${last}\n`);
  console.log(`Prices until ${last}`);
}

if (import.meta.main) {
  await main();
}
