import { stationsCsv } from '../../../lib/downloads.js';

export const GET = () => new Response(stationsCsv(), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
