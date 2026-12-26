import { foodCsv } from '../../../lib/downloads.js';
import { ministry } from '../../../lib/ministry.js';

export const getStaticPaths = () => ministry.foods.map(({ id }) => ({ params: { food: id } }));

export const GET = ({ params }) =>
  new Response(foodCsv(ministry, params.food), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
