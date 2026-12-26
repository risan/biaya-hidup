import { fuelPrice } from '../../../lib/fuel-prices.js';
import { fuelDate, fuelRegions, fuels, fuelSeen } from '../../../lib/fuel.js';

export const GET = () =>
  Response.json({
    date: fuelDate,
    seen: fuelSeen,
    fuels: Object.fromEntries(fuels.map(({ id, name }) => [id, name])),
    regions: Object.fromEntries(
      fuelRegions.map(({ code, name }) => [
        code,
        { name, prices: Object.fromEntries(fuels.map(({ id, rows }) => [id, fuelPrice(rows, code)])) },
      ]),
    ),
  });
