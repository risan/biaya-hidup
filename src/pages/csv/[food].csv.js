import { bank } from '../../lib/data.js';
import { foodCsv } from '../../lib/downloads.js';

export const getStaticPaths = () => bank.foods.map(({ id }) => ({ params: { food: id } }));

export const GET = ({ params }) =>
  new Response(foodCsv(bank, params.food), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
