// What people earn and spend, the poverty line, the unemployed and the human development index, from Statistics Indonesia
// (BPS).
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { parseCsv } from '../src/lib/csv.js';
import { ask, download } from './bps.js';
import { mergeDays, readDays, toCsv } from './pihps.js';

const DATA = new URL('../data/income/', import.meta.url).pathname;
const COUNTRY = '00';
const COUNTRY_ID = '9999';
const RUPIAH = { min: 50_000, max: 50_000_000 };
const PERCENT = { min: 0.01, max: 100 };
// The rows of the tables about the whole country: only the last one is used.
const COUNTRY_ROWS = new Map([
  ['1', { names: ['Kota'] }],
  ['2', { names: ['Desa'] }],
  ['3', { code: COUNTRY, names: ['Kota+Desa'] }],
]);
const TABLES = [
  {
    file: 'wages',
    id: 583,
    title: 'Rata-rata Upah/Gaji Bersih Sebulan Buruh/Karyawan/Pegawai Menurut Provinsi dan Jenis Pekerjaan Utama',
    column: 'Jumlah',
    periods: { Februari: '-02', Agustus: '-08' },
    since: 2016,
    range: RUPIAH,
  },
  {
    file: 'poverty-line',
    id: 624,
    title: 'Garis Kemiskinan Menurut Kabupaten/Kota',
    column: 'Tidak ada',
    periods: { Tahun: '' },
    since: 2004,
    range: RUPIAH,
  },
  // The numbers of the places are those of March too.
  {
    file: 'poverty-line',
    id: 182,
    title: 'Garis Kemiskinan (Rupiah/Kapita/Bulan) Menurut Daerah',
    column: 'Tidak ada',
    periods: { 'Semester 1 (Maret)': '' },
    since: 2011,
    range: RUPIAH,
    names: COUNTRY_ROWS,
  },
  {
    file: 'poor-share',
    id: 621,
    title: 'Persentase Penduduk Miskin (P0) Menurut Kabupaten/Kota',
    column: 'Tidak ada',
    periods: { Tahun: '' },
    since: 2004,
    range: PERCENT,
  },
  {
    file: 'poor-share',
    id: 184,
    title: 'Persentase Penduduk Miskin (P0) Menurut Daerah',
    column: 'Tidak ada',
    periods: { 'Semester 1 (Maret)': '' },
    since: 2011,
    range: PERCENT,
    names: COUNTRY_ROWS,
  },
  // The rates of August. For 2018 and later, the provinces are the same as in table 543. For 2017 they are not.
  {
    file: 'unemployment',
    id: 2824,
    title: 'Tingkat Pengangguran Terbuka menurut Jenis Kelamin dan Kabupaten/Kota',
    column: 'Jumlah',
    periods: { Tahun: '' },
    since: 2018,
    // Some regencies of the highlands of Papua have 0.
    range: { min: 0, max: 40 },
  },
  // The method with the life expectancy of the 2020 census. Table 413 has the one before, with other numbers.
  {
    file: 'hdi',
    id: 2205,
    title: '[Metode Baru] Indeks Pembangunan Manusia (Umur Harapan Hidup Hasil Long Form SP2020)',
    column: 'Tidak ada',
    periods: { Tahun: '' },
    since: 2020,
    range: { min: 20, max: 100 },
  },
];
// Wrong numbers of BPS, by table, period and region code. When BPS corrects one, its new number counts.
const MISTAKES = {
  // The wage of February again. Table 2475, with the same wages by industry, has another number, and all its other wages
  // are the same.
  '583 2025-08 31': { wrong: 4_878_943, right: 5_903_603 },
  // Jember, in rupiah.
  '624 2004 35.09': { wrong: 102, right: null },
};
const SPENDING_TABLE = 945;
const SPENDING_TITLE =
  'Rata-Rata Pengeluaran per Kapita Sebulan Untuk Makanan dan Bukan Makanan di Daerah Perkotaan dan Perdesaan Menurut Provinsi (rupiah)';
const SPENDING_PARTS = ['makanan', 'bukan makanan', 'jumlah'];
// West Nusa Tenggara in 2012: food and other spending are Rp41,416 more than the total, and any of the three can be wrong.
const UNCLEAR_SPENDING = '2012 52';
const MAX_ROUNDING = 2;
const MAX_JUMP = 2;

const plain = (html) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\u2011/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

// The numbers of a table by period and region code. `names` has the code and name of each number of BPS for a place.
export function readTable(answer, names, { id, title, column, periods, range, year }) {
  const table = answer.var?.[0];
  const only = (list, name) => {
    const matches = (list ?? []).filter(({ label }) => label.trim() === name);

    return matches.length === 1 ? matches[0] : null;
  };
  const part = only(answer.turvar, column);
  const missing = Object.keys(periods).filter((name) => !only(answer.turtahun, name));

  if (table?.val !== id || table.label.trim() !== title || !part || missing.length || !answer.vervar?.length) {
    throw new Error(
      `Table ${id} is not "${title}" with the column "${column}" and the periods ${Object.keys(periods).join(', ')}, ` +
        `but "${table?.label}"`,
    );
  }

  const found = new Map();
  const time = answer.tahun?.[0];

  // A year without numbers still has the columns and periods of the table, but no year.
  if (answer.tahun?.length === 0 && Object.keys(answer.datacontent ?? {}).length === 0) {
    return found;
  }

  if (time?.label !== String(year)) {
    throw new Error(`Table ${id} has ${time?.label}, not ${year}`);
  }

  for (const { val, label } of answer.vervar) {
    const place = names.get(String(val));

    if (!place?.names.includes(plain(label))) {
      throw new Error(`Place ${val} of table ${id} is "${label}", not "${place?.names.join('" or "')}"`);
    }

    for (const { val: period, label: name } of answer.turtahun) {
      if (!(name.trim() in periods)) {
        continue;
      }

      const date = `${year}${periods[name.trim()]}`;
      const official = answer.datacontent[`${val}${id}${part.val}${time.val}${period}`];
      const mistake = MISTAKES[`${id} ${date} ${place.code}`];
      const value = mistake?.wrong === official ? mistake?.right : official;

      if (!place.code || value === undefined || value === null) {
        continue;
      }

      if (!(Number.isFinite(value) && value >= range.min && value <= range.max)) {
        throw new Error(`Unexpected number ${value} for ${label} in ${date}`);
      }

      const other = found.get(date)?.[place.code];

      // BPS has two numbers for a place that moved to a new province of Papua.
      if (other !== undefined && other !== value) {
        throw new Error(`${label} has ${other} and ${value} in ${date}`);
      }

      found.set(date, { ...found.get(date), [place.code]: value });
    }
  }

  return found;
}

// The spending on food and in total, by year and region code. This table has no numbers for its cells, only HTML: the
// years of each part next to each other, and one row for each province.
export function readSpending({ title, table }, codes) {
  if (!plain(title).startsWith(SPENDING_TITLE)) {
    throw new Error(`Table ${SPENDING_TABLE} is "${title}"`);
  }

  const rows = [
    ...table
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .matchAll(/<tr.*?<\/tr>/gs),
  ].map(([row]) => [...row.matchAll(/<t[dh].*?<\/t[dh]>/gs)].map(([cell]) => plain(cell)));
  const parts = rows
    .map((cells) => cells.map((cell) => cell.toLowerCase()).filter((cell) => SPENDING_PARTS.includes(cell)))
    .find(({ length }) => length);
  const years = rows.map((cells) => cells.filter(Boolean)).find((cells) => /^20\d\d$/.test(cells[0])) ?? [];
  const count = years.length / SPENDING_PARTS.length;

  if (
    parts?.join() !== SPENDING_PARTS.join() ||
    !Number.isInteger(count) ||
    years.some((year, index) => Number(year) !== Number(years[0]) + (index % count))
  ) {
    throw new Error(`Table ${SPENDING_TABLE} has other columns: ${parts}, ${years}`);
  }

  const food = new Map();
  const total = new Map();
  const missing = new Set(codes.values());

  for (const [name, ...cells] of rows) {
    const code = codes.get(name?.replace(/ \d\)$/, ''));

    if (!code) {
      if (cells.some((cell) => /^\d+(\.\d{3})+$/.test(cell))) {
        throw new Error(`Table ${SPENDING_TABLE} has an unknown province "${name}"`);
      }

      continue;
    }

    missing.delete(code);

    years.slice(0, count).forEach((year, index) => {
      const texts = SPENDING_PARTS.map((_, part) => cells[part * count + index]);

      if (texts.every((text) => text === '-') || `${year} ${code}` === UNCLEAR_SPENDING) {
        return;
      }

      const [eaten, other, all] = texts.map((text) =>
        /^\d+(\.\d{3})+$/.test(text) ? Number(text.replaceAll('.', '')) : Number.NaN,
      );

      if (!(Math.abs(eaten + other - all) <= MAX_ROUNDING)) {
        throw new Error(`The spending of ${name} in ${year} does not add up: ${texts.join(', ')}`);
      }

      food.set(year, { ...food.get(year), [code]: eaten });
      total.set(year, { ...total.get(year), [code]: all });
    });
  }

  if (missing.size) {
    throw new Error(`Table ${SPENDING_TABLE} does not have ${[...missing].join(', ')}`);
  }

  return { food, total };
}

const isDoubled = (value, last) => value > last * MAX_JUMP || value < last / MAX_JUMP;
// Rupiah also never stays the same.
const isWrongRupiah = (value, last) => isDoubled(value, last) || value === last;
// How a number that is not in rupiah shows a mistake, next to the one before it. The share of unemployed people of a small
// regency can be 20 times the one of the year before, but it never moved by more than 7 points. The index moves slowly.
export const CHECKS = {
  'poor-share': isDoubled,
  unemployment: (value, last) => Math.abs(value - last) > 10,
  hdi: (value, last) => value > last * 1.25 || value < last / 1.25,
};

// The saved numbers with the new ones. A new period waits until it has every place of the one before: BPS is still filling
// it. Each number that is new or changed is compared with the ones before and after it, because BPS makes mistakes.
export function mergeNew(saved, found, isWrong = isWrongRupiah) {
  const merged = mergeDays(saved, found);
  const rows = new Map();
  const last = {};
  const wasNew = {};
  let before = {};
  const lastSaved = [...saved.keys()].sort().at(-1);

  for (const period of [...merged.keys()].sort()) {
    const row = merged.get(period);
    const lacking = Object.keys(before).filter((code) => !(code in row));

    if (lacking.length) {
      if (!saved.has(period)) {
        continue;
      }

      // Somebody added the newest row by hand, and BPS does not have the other places yet.
      if (period === lastSaved) {
        throw new Error(`${period} does not have ${lacking.join(', ')}`);
      }
    }

    for (const [code, value] of Object.entries(row)) {
      const isNew = saved.get(period)?.[code] !== value;
      if ((isNew || wasNew[code]) && isWrong(value, last[code])) {
        throw new Error(`${code} has ${value} in ${period}, after ${last[code]}`);
      }

      last[code] = value;
      wasNew[code] = isNew;
    }

    rows.set(period, row);
    before = row;
  }

  return rows;
}

// The last period that every table must have by now. BPS had the wages of February in July, and the other numbers of a
// year in December.
export function duePeriod(file, today) {
  const [year, month] = today.split('-').map(Number);

  if (file === 'wages') {
    return month >= 10 ? `${year}-02` : month >= 4 ? `${year - 1}-08` : `${year - 1}-02`;
  }

  return String(month >= 4 ? year - 1 : year - 2);
}

// The files without the last period that they must have.
export const lateFiles = (files, today) =>
  files
    .filter(({ file, rows }) => ([...rows.keys()].sort().at(-1) ?? '') < duePeriod(file, today))
    .map(({ file }) => file);

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' } } });
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const thisYear = Number(today.slice(0, 4));
  const from = Number(values.from ?? thisYear - 1);
  const places = parseCsv(await readFile(`${DATA}places.csv`, 'utf8'));
  const provinces = parseCsv(await readFile(`${DATA}../provinces.csv`, 'utf8'));
  const placeNames = new Map([
    [COUNTRY_ID, { code: COUNTRY, names: ['RATA-RATA', 'INDONESIA'] }],
    ...places.map((place) => [
      place.bps_id,
      { code: place.code, names: [place.bps_name, place.other_name].filter(Boolean) },
    ]),
  ]);
  // A file is also checked when BPS has no answer for it.
  const found = new Map(TABLES.map(({ file }) => [file, new Map()]));

  if (!process.env.BPS_API_KEY) {
    throw new Error('BPS_API_KEY is empty');
  }

  for (const { file, since, names = placeNames, ...table } of TABLES) {
    for (let year = Math.max(from, since); year <= thisYear; year += 1) {
      const answer = await download(table.id, year);

      if (answer) {
        found.set(file, mergeDays(found.get(file), readTable(answer, names, { ...table, year })));
      }
    }
  }

  const answer = await ask(
    `view/model/statictable/lang/ind/domain/0000/id/${SPENDING_TABLE}`,
    `Table ${SPENDING_TABLE}`,
  );
  const { food, total } = readSpending(
    answer.data,
    new Map([['Indonesia', COUNTRY], ...provinces.map(({ code, name }) => [name, code])]),
  );

  found.set('spending-food', food).set('spending', total);

  const files = [];

  for (const [file, rows] of found) {
    const path = `${DATA}${file}.csv`;

    files.push({ file, path, rows: mergeNew(await readDays(path), rows, CHECKS[file]) });
  }

  for (const { path, rows } of files) {
    await writeFile(path, toCsv(rows));
  }

  const late = lateFiles(files, today);

  console.log(files.map(({ file, rows }) => `${file} ${[...rows.keys()].sort().at(-1)}`).join(', '));

  // The numbers above are good, so the workflow saves them also when this fails.
  if (late.length) {
    throw new Error(`BPS has no new numbers for ${late.join(', ')}`);
  }
}

if (import.meta.main) {
  await main();
}
