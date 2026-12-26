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

// The newest list of a company counts. The same prices only move `seen`, the last day when somebody saw them.
export function addList(rows, { brand, time, prices, url }) {
  const date = time.slice(0, 10);
  const last = rows.findLast((row) => row.brand === brand);
  const codes = KINDS.map((kind) => [kind, prices[kind] ?? null]);

  if (date <= last.seen) {
    return rows;
  }

  if (codes.every(([kind, price]) => (Number(last[kind]) || null) === price)) {
    return rows.map((row) => (row === last ? { ...last, seen: date, url } : row));
  }

  for (const [kind, price] of codes) {
    const before = Number(last[kind]) || price;
    const isWrong =
      price !== null &&
      !(price >= LOWEST && price <= HIGHEST && price / before <= LARGEST_JUMP && before / price <= LARGEST_JUMP);

    if (isWrong) {
      throw new Error(`${brand} ${kind} went from ${before} to ${price}: ${url}`);
    }
  }

  return [...rows, { brand, from: date, seen: date, ...Object.fromEntries(codes), url }];
}

const textsOf = (node) => (typeof node === 'string' ? [node] : Object.values(node ?? {}).flatMap(textsOf));

export function readShell(json) {
  const table = textsOf(json).find((text) => text.includes('Harga per Liter')) ?? '';
  const prices = readPrices(table, BRANDS.shell.products);

  if (!Object.values(prices).some(Boolean)) {
    throw new Error('No prices on the page of Shell');
  }

  return prices;
}

// The lists of BP and Vivo in an article. A list that misses a fuel is not used: the newspaper could have forgotten it.
export function readArticle(html, url) {
  const time = html.match(/"datePublished"\s*:\s*"(\d{4}-\d\d-\d\dT\d\d:\d\d)[^"]*\+07:00"/)?.[1];

  if (!time) {
    throw new Error(`No date in ${url}`);
  }

  return ['bp', 'vivo'].flatMap((brand) => {
    const { products } = BRANDS[brand];
    const prices = readPrices(html, products);
    const isComplete = Object.keys(products).every((kind) => kind in prices);

    return isComplete && Object.values(prices).some(Boolean) ? [{ brand, time, prices, url }] : [];
  });
}

async function get(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; price-research)' },
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }

  return response.text();
}

async function readNews({ page, article }) {
  const links = [...new Set((await get(page)).match(article) ?? [])].slice(0, MAX_ARTICLES);
  const lists = [];

  for (const url of links) {
    await wait(PAUSE);
    lists.push(...readArticle(await get(url), url));
  }

  return lists;
}

async function run() {
  // Jakarta is 7 hours ahead, and the runner has UTC.
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const errors = [];
  // One source that fails must not stop the others.
  const attempt = async (work, otherwise) => {
    try {
      return await work();
    } catch (error) {
      errors.push(error);
      console.error(error.message);

      return otherwise;
    }
  };
  const shell = await attempt(
    async () => [
      {
        brand: 'shell',
        time: today,
        prices: readShell(JSON.parse(await get(`${SHELL_PAGE}.model.json`))),
        url: `${SHELL_PAGE}.html`,
      },
    ],
    [],
  );
  const news = [];

  for (const source of NEWS) {
    news.push(...(await attempt(() => readNews(source), [])));
  }

  // On the first day of a month, a newspaper can have a list with the old prices in the morning, and with the new ones later.
  const lists = new Map(
    [...shell, ...news]
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((list) => [`${list.time.slice(0, 10)} ${list.brand}`, list]),
  );
  let rows = parseCsv(await readFile(FILE, 'utf8'));

  for (const list of lists.values()) {
    rows = await attempt(() => addList(rows, list), rows);
  }

  await writeFile(
    FILE,
    toCsv(
      COLUMNS,
      rows.map((row) => COLUMNS.map((column) => row[column])),
    ),
  );

  for (const brand of Object.keys(BRANDS)) {
    const { seen } = rows.findLast((row) => row.brand === brand);

    console.log(`${brand}: seen on ${seen}`);

    if ((Date.parse(today) - Date.parse(seen)) / DAY > MAX_DAYS) {
      errors.push(new Error(`No new list of ${brand} since ${seen}. See README.md.`));
    }
  }

  if (errors.length) {
    throw new AggregateError(errors, errors.map(({ message }) => message).join('; '));
  }
}

if (import.meta.main) {
  await run();
}
