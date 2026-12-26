import { bankZip } from '../../lib/downloads.js';

export const GET = () => new Response(bankZip(), { headers: { 'Content-Type': 'application/zip' } });
