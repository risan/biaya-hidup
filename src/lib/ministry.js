// The survey of the Ministry of Trade (SP2KP), in almost every city and regency.
import { bank, regencies } from './data.js';
import { changeOf } from './prices.js';
import { createSurvey, load } from './survey.js';

export const ministry = createSurvey({
  folder: 'sp2kp',
  foods: load('sp2kp/foods').map(({ id, name, name_en: nameEn, group, unit, bank_food: bankFood }) => ({
    id,
    name,
    nameEn,
    group,
    unit,
    // The similar food at Bank Indonesia, or an empty text.
    bankFood,
  })),
  regions: regencies,
  provinceOf: ({ provinceCode }) => provinceCode,
});

const hasPrices = (survey, code) =>
  survey.foods.some(({ id }) =>
    survey
      .foodSeries(id)
      .raw.get(code)
      ?.some((price) => price !== null),
  );

export const inBank = ({ code }) => bank.regions.some((city) => city.code === code);
export const inMinistry = ({ code }) => hasPrices(ministry, code);

// Every place with a page.
export const places = regencies.filter((region) => inBank(region) || inMinistry(region));

// How far the price of the ministry is from the one of Bank Indonesia, on the last day of both. Null without a food
// that is the same in both surveys.
export function differenceFromBank(food, code) {
  if (!food.bankFood) {
    return null;
  }

  const day = [bank.date, ministry.date].sort()[0];
  const priceOn = (survey, id) =>
    survey
      .foodSeries(id)
      .filled.get(code)
      ?.at(survey.dates.findLastIndex((date) => date <= day));

  return changeOf(priceOn(ministry, food.id), priceOn(bank, food.bankFood));
}
