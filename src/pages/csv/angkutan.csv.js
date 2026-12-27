import { transportCsv } from '../../lib/downloads.js';

export const GET = () => new Response(transportCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
