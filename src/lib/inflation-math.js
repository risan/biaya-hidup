// The calculations with inflation. Changes are in percent, as at BPS: 3.01 is 3.01%. No imports: also for the browser.
const MONTHS_IN_YEAR = 12;

// The change over all these months together: [10, 10] is 21. Null when a month is missing.
export const linked = (changes) =>
  changes.includes(null) ? null : (changes.reduce((level, change) => level * (1 + change / 100), 1) - 1) * 100;

// The change in a year, for each month, from the changes by month.
export const yearlyFromMonthly = (changes) =>
  changes.map((_, index) =>
    index < MONTHS_IN_YEAR - 1 ? null : linked(changes.slice(index - MONTHS_IN_YEAR + 1, index + 1)),
  );
