import { waterCsv } from '../../lib/downloads.js';

export const GET = () => new Response(waterCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
