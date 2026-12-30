// Temporary: saves the raw answers of BPS about unemployment and the human development index.
import { mkdir, writeFile } from 'node:fs/promises';
import { ask } from './bps.js';

const save = (file, value) =>
  writeFile(`probe/${file}.json`, JSON.stringify(value).replaceAll(process.env.BPS_API_KEY, 'KEY'));
const list = (model, rest, name) => ask(`list/model/${model}/lang/ind/domain/0000/${rest}`, name);

await mkdir('probe', { recursive: true });

const vars = [];
let pages = 1;

for (let page = 1; page <= pages; page += 1) {
  const answer = await list('var', `page/${page}`, `Variables ${page}`);

  pages = answer.data[0].pages;
  vars.push(...answer.data[1]);
}

await save('vars', vars);

const wanted = vars.filter(
  ({ title }) => /pengangguran terbuka|pembangunan manusia|\bIPM\b/i.test(title) && !/gender/i.test(title),
);
console.log(wanted.map(({ var_id, title }) => `${var_id} ${title}`).join('\n'));

for (const { var_id: id } of wanted) {
  const years = (await list('th', `var/${id}`, `Years of ${id}`))?.data[1] ?? [];

  for (const { th_id: year, th } of years.filter(({ th }) => Number(th) >= 2010)) {
    const answer = await ask(`list/model/data/lang/ind/domain/0000/var/${id}/th/${year}`, `Table ${id} of ${th}`);

    if (answer) {
      await save(`${id}-${th}`, answer);
    }
  }

  console.log(`done ${id}: ${years.map(({ th }) => th).join(' ')}`);
}
