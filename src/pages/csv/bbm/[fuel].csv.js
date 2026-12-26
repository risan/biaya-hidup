import { fuelCsv } from '../../../lib/downloads.js';
import { fuels } from '../../../lib/fuel.js';

export const getStaticPaths = () => fuels.map(({ id }) => ({ params: { fuel: id } }));

export const GET = ({ params }) =>
  new Response(fuelCsv(params.fuel), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
