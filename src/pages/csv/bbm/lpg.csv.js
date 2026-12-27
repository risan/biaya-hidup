import { lpgCsv } from '../../../lib/downloads.js';

export const GET = () => new Response(lpgCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
