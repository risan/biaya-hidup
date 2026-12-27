import { rentCsv } from '../../lib/downloads.js';

export const GET = () => new Response(rentCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
