import { ministryZip } from '../../lib/downloads.js';

export const GET = () => new Response(ministryZip(), { headers: { 'Content-Type': 'application/zip' } });
