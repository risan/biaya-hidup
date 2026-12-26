import { electricityCsv } from '../../../lib/downloads.js';

export const GET = () => new Response(electricityCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
