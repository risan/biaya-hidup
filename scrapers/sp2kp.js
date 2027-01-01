// Daily retail prices in all cities and regencies, from the survey of the Ministry of Trade (SP2KP).
import './browser.js';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { parseCsv } from '../src/lib/csv.js';
import { isoDay, mergeDays, readDays, toCsv, wait } from './pihps.js';

const API = 'https://api-sp2kp.kemendag.go.id/report/api/average-price';
const DATA = new URL('../data/', import.meta.url).pathname;
const DAY = 86_400_000;
const PAUSE = 1000;
// A year of one food in a large province takes the server 8 seconds.
const MAX_DAYS = 366;
const LATE_DAYS = 14;
const STAPLE_FOODS = 1;
export const LEVELS = { country: 0, cities: 2 };

const isDay = (text) => /^\d{4}-\d\d-\d\d$/.test(text) && isoDay(Date.parse(text) || 0) === text;

// Returns day -> region code -> price. The answer has the region codes without the dot: 3273 is 32.73. `names` has the
// name that the source gives to each code, because a changed number would mix the prices of two regions.
export function readAnswer(rows, names, { province, from, to }) {
  const days = new Map();

  for (const { kode, wilayah, daftarHarga } of rows) {
    const code = `${kode.slice(0, 2)}.${kode.slice(2)}`;

    if (names.get(code) !== wilayah || !code.startsWith(province)) {
      throw new Error(`Region ${kode} in ${province} is "${wilayah}", not "${names.get(code)}"`);
    }

    for (const { date, harga } of daftarHarga) {
      if (!isDay(date) || date < from || date > to) {
        throw new Error(`Unexpected day ${date} for ${wilayah}`);
      }

      if (harga !== null && !(Number.isFinite(harga) && harga >= 0)) {
        throw new Error(`Unexpected price ${harga} for ${wilayah} on ${date}`);
      }

      // Wrong prices stay as they are; the site leaves them out.
      if (harga) {
        days.set(date, { ...days.get(date), [code]: Math.round(harga) });
      }
    }
  }

  return days;
}

// The answer with prices has no name of the food, so a changed number would mix two foods.
export function checkFoods(foods, rows) {
  if (!rows.length) {
    throw new Error('No prices on these days');
  }

  for (const { source_id: id, source_name: name, unit } of foods) {
    const row = rows.find((item) => item.variant_id === Number(id));

    if (row?.variant !== name || row.satuan !== unit || row.kuantitas !== 1) {
      throw new Error(`Food ${id} is not "${name}" per ${unit} any more, but "${row?.variant}" per ${row?.satuan}`);
    }
  }
}

export async function download(path, fields) {
  const body = new FormData();

  for (const [name, value] of Object.entries({ skip_sat_sun: true, tipe_komoditas: STAPLE_FOODS, ...fields })) {
    body.append(name, value);
  }

  for (let attempt = 1; ; attempt += 1) {
    await wait(PAUSE);

    try {
      const response = await fetch(`${API}/${path}`, { method: 'POST', body, signal: AbortSignal.timeout(60_000) });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const { status, data } = await response.json();

      if (status !== 'success' || (data !== null && !Array.isArray(data))) {
        throw new Error('No prices in the answer');
      }

      return data ?? [];
    } catch (error) {
      if (attempt === 4) {
        throw new Error(`${path} ${JSON.stringify(fields)}: ${error.message}`, { cause: error });
      }

      await wait(attempt * 5000);
    }
  }
}

async function save(food, found) {
  for (const [month, days] of Map.groupBy(found, ([day]) => day.slice(0, 7))) {
    const path = `${DATA}sp2kp/${food}/${month}.csv`;

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, toCsv(mergeDays(await readDays(path), new Map(days))));
  }
}

async function lastSavedDay(food) {
  const files = (await readdir(`${DATA}sp2kp/${food}`)).sort();

  return [...(await readDays(`${DATA}sp2kp/${food}/${files.at(-1)}`)).keys()].sort().at(-1);
}

// The first day to ask for, when the last saved prices are of `last`. Cities can report some days late.
export function startOf(last, to) {
  const start = Date.parse(last) - LATE_DAYS * DAY;

  return isoDay(Math.max(start, Date.parse(to) - (MAX_DAYS - 1) * DAY));
}

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' } } });
  const to = values.to ?? isoDay(Date.now() + 7 * 3_600_000);
  const foods = parseCsv(await readFile(`${DATA}sp2kp/foods.csv`, 'utf8'));
  // Without days of its own, each food starts at its last prices, also after a run that stopped halfway.
  const isDaily = !values.from && !values.to;
  const from = values.from ?? startOf(to, to);
  const regencies = parseCsv(await readFile(`${DATA}regencies.csv`, 'utf8'));
  const names = new Map(regencies.map((row) => [row.code, row.source_name]));
  const provinces = [...new Set(regencies.map(({ code }) => code.slice(0, 2)))];
  const stopped = [];

  if (!(Date.parse(from) <= Date.parse(to))) {
    throw new Error(`No days from ${from} to ${to}`);
  }

  if (Date.parse(to) - Date.parse(from) >= MAX_DAYS * DAY) {
    throw new Error(`Ask for at most ${MAX_DAYS} days`);
  }

  checkFoods(
    foods,
    await download('export-area-daily-json', {
      start_date: from,
      end_date: to,
      level: LEVELS.country,
      variant_ids: '',
      kode_provinsi: '',
      kode_kab_kota: '',
      pasar_id: '',
    }),
  );

  for (const food of foods) {
    const start = isDaily ? startOf(await lastSavedDay(food.id), to) : from;
    let found = new Map();

    for (const province of provinces) {
      const rows = await download('export-variant-daily-json', {
        start_date: start,
        end_date: to,
        level: LEVELS.cities,
        variant_id: food.source_id,
        kode_provinsi: province,
        kode_kab_kota: '',
      });

      found = mergeDays(found, readAnswer(rows, names, { province, from: start, to }));
    }

    await save(food.id, found);

    const newest = [...found.keys()].sort().at(-1) ?? '';

    console.log(`${food.id}: ${found.size} days, until ${newest}`);

    // Old prices still arrive when the ministry has no new ones any more.
    if (newest < from) {
      stopped.push(food.id);
    }
  }

  if (stopped.length) {
    throw new Error(`No city has a price from ${from} to ${to} of ${stopped.join(', ')}`);
  }
}

if (import.meta.main) {
  await main();
}
