// Daily retail prices in all cities and regencies, from the survey of the Ministry of Trade (SP2KP).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { parseCsv } from '../src/lib/csv.js';
import { isoDay, mergeDays, readDays, splitRange, toCsv, wait } from './pihps.js';

const API = 'https://api-sp2kp.kemendag.go.id/report/api/average-price';
const DATA = new URL('../data/', import.meta.url).pathname;
const DAY = 86_400_000;
const PAUSE = 1000;
// A year of one food in a large province takes the server 8 seconds.
const MAX_DAYS = 366;
const STAPLE_FOODS = 1;
const LEVELS = { country: 0, cities: 2 };

// Returns day -> region code -> price. The answer has the region codes without the dot: 3273 is 32.73.
export function readAnswer(rows, province, codes) {
  const days = new Map();

  for (const { kode, wilayah, daftarHarga } of rows) {
    const code = `${kode.slice(0, 2)}.${kode.slice(2)}`;

    if (!codes.has(code) || !code.startsWith(province)) {
      throw new Error(`Unknown region ${kode} ${wilayah} in ${province}`);
    }

    for (const { date, harga } of daftarHarga) {
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || (harga !== null && !(Number.isFinite(harga) && harga >= 0))) {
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
  for (const { source_id: id, source_name: name, unit } of foods) {
    const row = rows.find((item) => item.variant_id === Number(id));

    if (row?.variant !== name || row.satuan !== unit || row.kuantitas !== 1) {
      throw new Error(`Food ${id} is not "${name}" per ${unit} any more, but "${row?.variant}" per ${row?.satuan}`);
    }
  }
}

async function download(path, fields) {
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

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' }, to: { type: 'string' } } });
  const to = values.to ?? isoDay(Date.now() + 7 * 3_600_000);
  // Cities can report some days late.
  const from = values.from ?? isoDay(Date.parse(to) - 14 * DAY);
  const foods = parseCsv(await readFile(`${DATA}sp2kp/foods.csv`, 'utf8'));
  const regencies = parseCsv(await readFile(`${DATA}regencies.csv`, 'utf8'));
  const codes = new Set(regencies.map(({ code }) => code));
  const provinces = [...new Set(regencies.map(({ code }) => code.slice(0, 2)))];
  let newest = '';

  for (const [start, end] of splitRange(from, to, MAX_DAYS)) {
    const range = { start_date: start, end_date: end };

    checkFoods(
      foods,
      await download('export-area-daily-json', {
        ...range,
        level: LEVELS.country,
        variant_ids: '',
        kode_provinsi: '',
        kode_kab_kota: '',
        pasar_id: '',
      }),
    );

    for (const food of foods) {
      let found = new Map();

      for (const province of provinces) {
        const fields = { ...range, level: LEVELS.cities, variant_id: food.source_id, kode_kab_kota: '' };
        const rows = await download('export-variant-daily-json', { ...fields, kode_provinsi: province });

        found = mergeDays(found, readAnswer(rows, province, codes));
      }

      await save(food.id, found);
      newest = [newest, ...found.keys()].sort().at(-1);
      console.log(`${start} to ${end}, ${food.id}: ${found.size} days`);
    }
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
