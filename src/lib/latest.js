import { cities, dates, DATA_DATE, foods, foodSeries, lastDate, reportingCount, summarize } from './data.js';

// The pages round again to show a number, so these files keep more digits than anyone sees.
const rounded = (value, digits) => (value === null ? null : Number(value.toFixed(digits)));

const compact = ({ price, changes }) => ({
  price: rounded(price, 2),
  changes: Object.fromEntries(Object.entries(changes).map(([period, change]) => [period, rounded(change, 6)])),
});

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
          average: compact(summarize(national)),
          cities: Object.fromEntries(
            cities
              .filter(({ code }) => filled.get(code).at(-1) !== null)
              .map(({ code }) => [code, { ...compact(summarize(filled.get(code))), date: lastDate(raw.get(code)) }]),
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

      return [id, (code ? raw.get(code) : national).map((price) => rounded(price, 2))];
    }),
  ),
});
