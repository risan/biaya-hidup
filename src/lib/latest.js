// The newest prices of a survey: of all cities together, and of each city.
export const latestPrices = ({ foods, regions, date, reportingCount, foodSeries, summarize, lastDate, sameSince }) => ({
  date,
  reporting_cities: reportingCount,
  foods: Object.fromEntries(
    foods.map(({ id }) => {
      const { national, filled, raw } = foodSeries(id);

      return [
        id,
        {
          average: summarize(national),
          cities: Object.fromEntries(
            regions
              .filter(({ code }) => filled.get(code).at(-1) !== null)
              .map(({ code }) => [
                code,
                {
                  ...summarize(filled.get(code)),
                  date: lastDate(raw.get(code)),
                  same_since: sameSince(raw.get(code)),
                },
              ]),
          ),
        },
      ];
    }),
  ),
});

// Every day of one city, or of the average of all cities.
export const history = ({ foods, dates, foodSeries }, code) => ({
  dates,
  foods: Object.fromEntries(
    foods.map(({ id }) => {
      const { national, raw } = foodSeries(id);

      return [id, code ? raw.get(code) : national];
    }),
  ),
});
