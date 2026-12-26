import { inflationZip } from '../../lib/downloads.js';

export const GET = () => new Response(inflationZip(), { headers: { 'Content-Type': 'application/zip' } });
