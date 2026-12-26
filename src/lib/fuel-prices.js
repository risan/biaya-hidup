// Reads the rows of a fuel: { from, until, <region code>: price }. Runs both at build time and in the browser, so it
// must not import Node modules.
const priceIn = (row, code) => Number(row[code]) || null;

const DAY = 86_400_000;
// The container at home saves the date once a week. After more days than this without it, a price can have changed.
const MAX_UNSEEN = 15;

export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
// Also true for a date that cannot be read.
export const isUnseen = (seen, date) => !((Date.parse(date) - Date.parse(seen)) / DAY <= MAX_UNSEEN);

// Null when the fuel is not sold in the region.
export const fuelPrice = (rows, code) => priceIn(rows.at(-1), code);

// From new to old: { from, until, price }. `until` is empty for today, and `price` is null for a time without a
// known price. The newest list is complete, so a fuel without a price there is `isNotSold`.
export function fuelHistory(rows, code) {
  const periods = [];

  for (const row of rows) {
    const price = priceIn(row, code);
    const last = periods.at(-1);
    const isNext = last && addDays(last.until, 1) === row.from;

    if (price === null) {
      continue;
    }

    if (isNext && last.price === price) {
      last.until = row.until;
      continue;
    }

    if (last && !isNext) {
      periods.push({ from: addDays(last.until, 1), until: addDays(row.from, -1), price: null });
    }

    periods.push({ from: row.from, until: row.until, price });
  }

  const last = periods.at(-1);

  if (last?.until) {
    const { from } = rows.at(-1);
    const next = addDays(last.until, 1);

    if (next < from) {
      periods.push({ from: next, until: addDays(from, -1), price: null });
    }

    periods.push({ from, until: '', price: null, isNotSold: true });
  }

  return periods.reverse();
}
