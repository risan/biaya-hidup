// The fuel prices of Shell, from its own page, and of BP and Vivo, from two newspapers. The site of BP does not answer
// programs, and we found no site of Vivo.
import { readFile, writeFile } from 'node:fs/promises';
import { parseCsv, toCsv } from '../src/lib/csv.js';
import { BRANDS, KINDS } from '../src/lib/station-names.js';

const FILE = new URL('../data/fuel/stations.csv', import.meta.url).pathname;
const COLUMNS = ['brand', 'from', 'seen', ...KINDS, 'url'];
const SHELL_PAGE = 'https://www.shell.co.id/in_id/pengendara-bermotor/bahan-bakar-shell/harga-bahan-bakar-shell';
// Each page has the newest articles about fuel prices. The lists of all stations have these words in their address.
const NEWS = [
  {
    page: 'https://www.cnbcindonesia.com/tag/harga-bbm',
    article: /https:\/\/www\.cnbcindonesia\.com\/news\/\d+-4-\d+\/[a-z0-9-]*harga-bbm[a-z0-9-]*spbu[a-z0-9-]*/g,
  },
  {
    page: 'https://www.detik.com/tag/harga-bbm',
    article: /https:\/\/finance\.detik\.com\/energi\/d-\d+\/[a-z0-9-]*harga-bbm[a-z0-9-]*spbu[a-z0-9-]*/g,
  },
];
const MAX_ARTICLES = 3;
const PAUSE = 3000;
// In rupiah per litre.
const [LOWEST, HIGHEST] = [8000, 60_000];
const LARGEST_JUMP = 1.5;
// Detik has a list of all stations at the start of each month.
const MAX_DAYS = 45;
const DAY = 86_400_000;

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

// Each paragraph, table row and list item on a line of its own.
const linesOf = (html) =>
  html
    .replace(/<(script|style)\b.*?<\/\1>/gs, '')
    .replaceAll('\n', ' ')
    .replace(/<(?:br|\/p|\/li|\/tr|\/div|\/h\d)\b[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&nbsp;', ' ')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim());

// The prices of a company in a list with lines such as "BP 92: Rp 16.130 per liter", or "Shell Super: -" for a fuel that is
// not there now. A fuel without a line is missing in the result.
export function readPrices(html, products) {
  const lines = linesOf(html);
  const found = Object.entries(products).flatMap(([kind, name]) => {
    const line = new RegExp(
      `^(?:VIVO )?${name.replace('+', '\\+')}(?: \\([^)]*\\))? ?:? ?(?:seharga )?(?:(?:Rp ?)?(\\d{1,2}\\.\\d{3})|-)(?: ?(?:per |/)liter)?\\.?$`,
      'i',
    );
    const prices = lines.map((text) => text.match(line)).filter(Boolean);

    if (new Set(prices.map(([, price]) => price)).size > 1) {
      throw new Error(`${name} has two prices`);
    }

    return prices.length ? [[kind, prices[0][1] ? Number(prices[0][1].replace('.', '')) : null]] : [];
  });

  return Object.fromEntries(found);
}

const lastPrice = (rows, kind) => Number(rows.findLast((row) => row[kind])?.[kind]) || null;

// The newest list of a company counts. The same prices only move `seen`, the last time when somebody saw them.
export function addList(rows, { brand, time, prices, url }) {
  const ofBrand = rows.filter((row) => row.brand === brand);
  const last = ofBrand.at(-1);
  const next = KINDS.map((kind) => [kind, prices[kind] ?? null]);

  if (time <= last.seen) {
    return rows;
  }

  if (next.every(([kind, price]) => (Number(last[kind]) || null) === price)) {
    return rows.map((row) => (row === last ? { ...last, seen: time, url } : row));
  }

  for (const [kind, price] of next) {
    // A fuel can be gone for some time. Without an older price, the one of another company is close.
    const before = lastPrice(ofBrand, kind) ?? lastPrice(rows, kind);
    const isGood =
      price === null ||
      (price >= LOWEST && price <= HIGHEST && price / before <= LARGEST_JUMP && before / price <= LARGEST_JUMP);

    if (!isGood) {
      throw new Error(`${brand} ${kind} went from ${before} to ${price}: ${url}`);
    }
  }

  const from = time.slice(0, 10);
  const row = { brand, from, seen: time, ...Object.fromEntries(next), url };

  // On the first day of a month, a list can still have the old prices in the morning.
  return last.from === from ? rows.map((item) => (item === last ? row : item)) : [...rows, row];
}

const textsOf = (node) => (typeof node === 'string' ? [node] : Object.values(node ?? {}).flatMap(textsOf));

// A fuel that is not there now has no row in the table. So each row must be read, or its fuel would look gone.
export function readShell(json) {
  const table = textsOf(json).find((text) => text.includes('Harga per Liter')) ?? '';
  const prices = readPrices(table, BRANDS.shell.products);
  const rows = (table.match(/<tr\b/g) ?? []).length - 1;

  if (rows < 1 || Object.keys(prices).length !== rows) {
    throw new Error('The price table of Shell has changed');
  }

  return prices;
}

export function readTime(html, url) {
  const time = html.match(/"datePublished"\s*:\s*"(\d{4}-\d\d-\d\dT\d\d:\d\d)[^"]*\+07:00"/)?.[1];

  if (!time) {
    throw new Error(`No date in ${url}`);
  }

  return time;
}

// The prices of BP or Vivo in an article. Null when the list misses a fuel: the newspaper could have forgotten it.
export function readArticle(html, brand) {
  const { products } = BRANDS[brand];
  const prices = readPrices(html, products);
  const isComplete = Object.keys(products).every((kind) => kind in prices);

  return isComplete && Object.values(prices).some(Boolean) ? prices : null;
}

const samePrices = (a, b) => KINDS.every((kind) => (a[kind] ?? null) === (b[kind] ?? null));

// Returns the new rows, and what went wrong: one source, article or list that fails must not stop the others. `get` gives
// the text of an address, and `now` is the time in Jakarta.
export async function update(before, { get, now }) {
  const errors = [];
  const lists = [];
  const attempt = async (work) => {
    try {
      return await work();
    } catch (error) {
      errors.push(error);

      return null;
    }
  };

  await attempt(async () => {
    const prices = readShell(JSON.parse(await get(`${SHELL_PAGE}.model.json`)));

    lists.push({ brand: 'shell', time: now, prices, url: `${SHELL_PAGE}.html` });
  });

  for (const { page, article } of NEWS) {
    const links = (await attempt(async () => (await get(page)).match(article))) ?? [];

    for (const url of [...new Set(links)].slice(0, MAX_ARTICLES)) {
      await attempt(async () => {
        const html = await get(url);
        const time = readTime(html, url);

        for (const brand of ['bp', 'vivo']) {
          const prices = await attempt(() => readArticle(html, brand));

          if (prices) {
            lists.push({ brand, time, prices, url });
          }
        }
      });
    }
  }

  let rows = before;
  const used = new Map();

  for (const list of lists.sort((a, b) => a.time.localeCompare(b.time))) {
    const added = (await attempt(() => addList(rows, list))) ?? rows;
    const other = used.get(list.brand);

    if (added === rows) {
      continue;
    }

    // The later one is saved, but one of the two could have a typing error.
    if (other?.time.slice(0, 10) === list.time.slice(0, 10) && !samePrices(other.prices, list.prices)) {
      errors.push(new Error(`Two lists of ${list.brand} on one day are different: ${other.url} and ${list.url}`));
    }

    rows = added;
    used.set(list.brand, list);
  }

  for (const brand of Object.keys(BRANDS)) {
    const { seen } = rows.findLast((row) => row.brand === brand);

    if ((Date.parse(now.slice(0, 10)) - Date.parse(seen.slice(0, 10))) / DAY > MAX_DAYS) {
      errors.push(new Error(`No new list of ${brand} since ${seen}. See README.md.`));
    }
  }

  return { rows, errors };
}

// There are nine addresses at most. When all of them are down, this takes 12 of the 15 minutes of stations.yml, so that the
// prices of a source that did answer are still saved.
async function getSlowly(url) {
  for (let attempt = 1; ; attempt += 1) {
    await wait(attempt * PAUSE);

    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; price-research)' },
        signal: AbortSignal.timeout(20_000),
      });

      if (!response.ok) {
        throw new Error(`${url} answered ${response.status}`);
      }

      return await response.text();
    } catch (error) {
      if (attempt === 3) {
        throw error;
      }
    }
  }
}

if (import.meta.main) {
  // Jakarta is 7 hours ahead, and the runner has UTC.
  const now = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 16);
  const { rows, errors } = await update(parseCsv(await readFile(FILE, 'utf8')), { get: getSlowly, now });

  await writeFile(
    FILE,
    toCsv(
      COLUMNS,
      rows.map((row) => COLUMNS.map((column) => row[column])),
    ),
  );

  for (const brand of Object.keys(BRANDS)) {
    console.log(`${brand}: seen on ${rows.findLast((row) => row.brand === brand).seen}`);
  }

  if (errors.length) {
    throw new AggregateError(errors, errors.map(({ message }) => message).join('; '));
  }
}
