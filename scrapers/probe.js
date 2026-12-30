// Temporary: saves the raw answers of BPS for the tables of the collector.
import { mkdir, writeFile } from 'node:fs/promises';
import { download } from './bps.js';

const TABLES = { 583: 2016, 624: 2004, 182: 2011, 621: 2004, 184: 2011, 2824: 2017, 2205: 2019 };

await mkdir('probe', { recursive: true });

for (const [id, since] of Object.entries(TABLES)) {
  for (let year = since; year <= 2027; year += 1) {
    const answer = await download(Number(id), year);

    await writeFile(`probe/${id}-${year}.json`, JSON.stringify(answer).replaceAll(process.env.BPS_API_KEY, 'KEY'));
  }

  console.log(`done ${id}`);
}
