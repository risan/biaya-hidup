import { provinceWages, wageYear } from '../../../lib/wages.js';

export const GET = () =>
  Response.json({
    year: wageYear,
    provinces: Object.fromEntries(
      provinceWages.map(({ code, name, wage, change, history }) => [
        code,
        { name, wage, change, history: Object.fromEntries(history.map((item) => [item.year, item.wage])) },
      ]),
    ),
  });
