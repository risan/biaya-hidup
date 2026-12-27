import { schoolCsv } from '../../lib/downloads.js';

export const GET = () => new Response(schoolCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
