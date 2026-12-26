import { COUNTRY, inflationPlaces, latestInflation, month } from '../../../lib/inflation.js';

export const GET = () =>
  Response.json({
    month,
    indonesia: latestInflation(COUNTRY),
    places: Object.fromEntries(inflationPlaces.map(({ code }) => [code, latestInflation(code)])),
  });
