import { costCsv } from '../../../lib/downloads.js';

export const GET = () => new Response(costCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
