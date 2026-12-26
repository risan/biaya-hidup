import { wageCsv } from '../../../lib/downloads.js';

export const GET = () => new Response(wageCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
