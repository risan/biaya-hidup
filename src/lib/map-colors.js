// The colours of the map. Prices have one hue, from low to high. Changes have two hues around a grey middle:
// blue for cheaper, orange for more expensive.
const PRICE = {
  light: ['#dfe2f2', '#b9c0e3', '#929cd1', '#6b77bb', '#4752a0', '#28327a'],
  dark: ['#2b3052', '#404a80', '#5966ad', '#7a87cf', '#a3ade9', '#d5dbfb'],
};
const CHANGE = {
  light: ['#1f5f99', '#6a9fce', '#b7d0e6', '#d8d4ca', '#f0c3a0', '#d9824a', '#a8461a'],
  dark: ['#8fc3f2', '#4f8dc4', '#335879', '#45464b', '#7d4a2b', '#c4703a', '#f7a671'],
};
export const UNKNOWN = { light: '#efece5', dark: '#26272a' };

// A price moves more in a year than in a week.
const CHANGE_LIMITS = {
  day: [0.005, 0.02, 0.05],
  week: [0.005, 0.03, 0.1],
  month: [0.01, 0.05, 0.15],
  year: [0.02, 0.1, 0.25],
};

const stepOf = (value, limits) => limits.filter((limit) => value >= limit).length;

export const priceColors = (limits, theme) => {
  const colors = PRICE[theme];
  const first = Math.floor((colors.length - limits.length - 1) / 2);

  return colors.slice(first, first + limits.length + 1);
};
export const changeColors = (theme) => CHANGE[theme];
export const changeLimits = (period) => CHANGE_LIMITS[period];

export const priceColor = (price, limits, theme) => priceColors(limits, theme)[stepOf(price, limits)];

// The colour of each place by its code, from [code, number] pairs. A place without a number is left out, so that the map
// gives it the colour of no data.
export const numberColors = (entries, limits, theme) =>
  Object.fromEntries(
    entries
      .filter(([, value]) => Number.isFinite(value))
      .map(([code, value]) => [code, priceColor(value, limits, theme)]),
  );

export function changeColor(change, period, theme) {
  const step = stepOf(Math.abs(change), CHANGE_LIMITS[period]);

  return CHANGE[theme][3 + (change < 0 ? -step : step)];
}

// Around the target of Bank Indonesia, 1.5% to 3.5% in a year, which is grey.
const BELOW_TARGET = [-1, 0, 1.5];
const ABOVE_TARGET = [3.5, 5, 7];
export const INFLATION_LIMITS = [...BELOW_TARGET, ...ABOVE_TARGET];

// Both ends of the target are inside it.
export const inflationColor = (percent, theme) =>
  CHANGE[theme][stepOf(percent, BELOW_TARGET) + ABOVE_TARGET.filter((limit) => percent > limit).length];
