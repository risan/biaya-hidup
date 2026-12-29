// The calculations with prices. Runs both at build time and in the browser, so it must not import Node modules.
const DAY = 86_400_000;

// A city that did not report keeps its last price for this many days.
const MAX_AGE = 14;
// The days that a change looks back. A day means the survey day before.
export const PERIODS = { day: 0, week: 7, month: 30, year: 365 };

// Many mistakes are the sum of three markets, and some stay for a week.
const FAR = 2.5;
const MAX_MISTAKE_DAYS = 10;

const age = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY;

// Gives each day without a price the last one before it: [100, null, 120] is [100, 100, 120].
export function fillForward(prices, dates) {
  let last = -1;
  let isOld = true;

  return prices.map((price, index) => {
    if (price !== null) {
      last = index;
      isOld = false;

      return price;
    }

    // Reading dates is slow, so it stops at the first day that is too late.
    isOld ||= age(dates[last], dates[index]) > MAX_AGE;

    return isOld ? null : prices[last];
  });
}

// Leaves out typing errors of the source: a price far from both the one before and the one after it. A price that stays
// high or low is real: chili can become three times as expensive in a week. The newest price has nothing after it, so
// a big jump waits one survey for its proof, also when the price is the same then.
export function withoutMistakes(prices) {
  const runs = [];

  prices.forEach((price, index) => {
    if (price !== null && price === runs.at(-1)?.price) {
      runs.at(-1).days.push(index);
    } else if (price !== null) {
      runs.push({ price, days: [index] });
    }
  });

  const result = [...prices];
  let last;

  runs.forEach(({ price, days }, index) => {
    const next = runs[index + 1]?.price;
    // The first price has nothing before it, so the two after it count.
    const others = last ? [last, next ?? last] : [next, runs[index + 2]?.price];
    const isMistake =
      days.length <= (next ? MAX_MISTAKE_DAYS : 1) &&
      (others.every((other) => price > other * FAR) || others.every((other) => price * FAR < other));

    if (isMistake) {
      for (const day of days) {
        result[day] = null;
      }
    } else {
      last = price;
    }
  });

  return result;
}

const mean = (prices) => prices.reduce((total, price) => total + price, 0) / prices.length;

// The average of the province averages, as the source does it: a province with ten cities counts as much as one with two.
// `provinces` has the province of each price.
export function average(prices, provinces) {
  const groups = new Map();

  prices.forEach((price, index) => {
    if (price !== null) {
      const group = groups.get(provinces[index]) ?? { total: 0, count: 0 };

      group.total += price;
      group.count += 1;
      groups.set(provinces[index], group);
    }
  });

  return groups.size ? mean([...groups.values()].map(({ total, count }) => total / count)) : null;
}

// The average of the cities on the last day, and from there back in time by the change in the cities that have a price
// on both days. So a city that joins or leaves the survey does not look like a change of the price.
export function linkedAverage(cities, provinces) {
  const length = cities[0]?.length ?? 0;
  const levels = Array(length).fill(null);

  for (let index = length - 1; index >= 0; index -= 1) {
    const next = levels[index + 1] ?? null;
    const today = cities.map((prices) => prices[index]);

    if (next === null) {
      levels[index] = average(today, provinces);
    } else {
      const isInBoth = cities.map((prices) => prices[index] !== null && prices[index + 1] !== null);
      const averageOf = (day) =>
        average(
          cities.map((prices, city) => (isInBoth[city] ? prices[day] : null)),
          provinces,
        );

      levels[index] = isInBoth.includes(true) ? (next * averageOf(index)) / averageOf(index + 1) : null;
    }
  }

  return levels;
}

// The position of the day to compare the last day with, or -1.
export function indexBefore(dates, period) {
  const last = dates.length - 1;

  if (period === 'day') {
    return last - 1;
  }

  const target = new Date(Date.parse(dates[last]) - PERIODS[period] * DAY).toISOString().slice(0, 10);
  const index = dates.findLastIndex((date) => date <= target);

  return index >= 0 && age(dates[index], target) <= MAX_AGE ? index : -1;
}

export const changeOf = (now, before) => (now && before ? now / before - 1 : null);

// The limits between the colours of the map, so that each colour has about the same number of cities.
// A limit on the map is a round number: for a wage, for an expensive food, and for a cheap one.
const ROUND_TO = [
  [1_000_000, 100_000],
  [20_000, 1000],
  [0, 500],
];

export function priceSteps(prices, count = 6) {
  const known = prices.filter((price) => price !== null).sort((a, b) => a - b);

  if (!known.length) {
    return [];
  }

  const [, size] = ROUND_TO.find(([from]) => known.at(-1) >= from);
  const limits = Array.from({ length: count - 1 }, (_, index) => {
    const limit = known[Math.floor((known.length * (index + 1)) / count)];

    return Math.round(limit / size) * size;
  });

  return [...new Set(limits)].filter((limit) => limit > known[0]);
}
