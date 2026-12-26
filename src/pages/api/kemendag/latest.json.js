import { latestPrices } from '../../../lib/latest.js';
import { ministry } from '../../../lib/ministry.js';

export const GET = () => Response.json(latestPrices(ministry));
