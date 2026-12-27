import { livingWageCsv } from '../../../lib/downloads.js';

export const GET = () => new Response(livingWageCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
