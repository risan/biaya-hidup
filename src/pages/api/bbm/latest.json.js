import { fuelPrice } from '../../../lib/fuel-prices.js';
import { fuelDate, fuelRegions, fuels } from '../../../lib/fuel.js';

export const GET = () =>
  Response.json({
    from: fuelDate,
    fuels: Object.fromEntries(fuels.map(({ id, name }) => [id, name])),
    regions: Object.fromEntries(
      fuelRegions.map(({ code, name }) => [
        code,
        { name, prices: Object.fromEntries(fuels.map(({ id, rows }) => [id, fuelPrice(rows, code)])) },
      ]),
    ),
  });
