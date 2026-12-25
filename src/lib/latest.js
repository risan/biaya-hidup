import { cities, dates, DATA_DATE, foods, foodSeries, lastDate, reportingCount, summarize } from './data.js';

// The newest prices: of all cities together, and of each city.
export const latestPrices = () => ({
  date: DATA_DATE,
  reporting_cities: reportingCount,
  foods: Object.fromEntries(
    foods.map(({ id }) => {
      const { national, filled, raw } = foodSeries(id);

      return [
        id,
        {
          average: summarize(national),
          cities: Object.fromEntries(
            cities
              .filter(({ code }) => filled.get(code).at(-1) !== null)
              .map(({ code }) => [code, { ...summarize(filled.get(code)), date: lastDate(raw.get(code)) }]),
          ),
        },
      ];
    }),
  ),
});

// Every day of one city, or of the average of all cities.
export const history = (code) => ({
  dates,
  foods: Object.fromEntries(
    foods.map(({ id }) => {
      const { national, raw } = foodSeries(id);

      return [id, code ? raw.get(code) : national];
    }),
  ),
});
