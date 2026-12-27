import { INCOME_FILES, incomeCsv } from '../../../lib/downloads.js';

export const getStaticPaths = () => Object.keys(INCOME_FILES).map((file) => ({ params: { file } }));

export const GET = ({ params }) =>
  new Response(incomeCsv(params.file), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
