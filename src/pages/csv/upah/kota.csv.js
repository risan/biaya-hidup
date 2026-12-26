import { cityWageCsv } from '../../../lib/downloads.js';

export const GET = () => new Response(cityWageCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
