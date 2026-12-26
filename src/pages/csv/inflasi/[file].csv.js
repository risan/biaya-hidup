import { inflationCsv, INFLATION_FILES } from '../../../lib/downloads.js';

export const getStaticPaths = () => INFLATION_FILES.map(({ id }) => ({ params: { file: id } }));

export const GET = ({ params }) =>
  new Response(inflationCsv(params.file), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
