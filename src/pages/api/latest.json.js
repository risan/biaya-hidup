import { bank } from '../../lib/data.js';
import { latestPrices } from '../../lib/latest.js';

export const GET = () => Response.json(latestPrices(bank));
