// The electricity prices of PLN for homes, in rupiah per kWh. They are the same in all of Indonesia, and the government
// decides every three months.
import { load } from './survey.js';

// `va` is the lowest power of a group. The first two are only for homes with a subsidy.
export const POWERS = [
  { id: '450-subsidi', va: 450, hasSubsidy: true },
  { id: '900-subsidi', va: 900, hasSubsidy: true },
  { id: '900', va: 900 },
  { id: '1300', va: 1300 },
  { id: '2200', va: 2200 },
  { id: '3500', va: 3500, upTo: 5500 },
  { id: '6600', va: 6600, isOpen: true },
];

// With a monthly bill, homes with a subsidy pay a fixed part for their power, and more for each kWh after the first ones.
// From regulation 7/2024 of the Ministry of Energy: { until (kWh), price }.
export const SUBSIDY_BLOCKS = [
  { va: 450, fixed: 4950, blocks: [{ until: 30, price: 169 }, { until: 60, price: 360 }, { price: 495 }] },
  { va: 900, fixed: 18_000, blocks: [{ until: 20, price: 275 }, { until: 60, price: 445 }, { price: 495 }] },
];

// A monthly bill without a subsidy is never lower than the price of 40 hours at full power.
export const lowestBill = (va, price) => (40 * va * price) / 1000;

export const electricityRows = load('electricity/household');

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

// Prices can be announced before they start.
export function currentPrices(rows = electricityRows, date = today()) {
  const row = rows.findLast(({ from }) => from <= date);

  return { ...row, isOld: row.until < date, prices: Object.fromEntries(POWERS.map(({ id }) => [id, Number(row[id])])) };
}
