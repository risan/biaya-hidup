// What Wilayah ID shows on its page of a region. All sites that it opens have this form, with ready texts, so that it
// needs to know nothing about prices.
import { provinces } from './data.js';
import { formatDate, formatMonth, formatPercent, formatPrice, formatRupiah } from './format.js';
import { LOCALES, localizeHref } from './i18n.js';
import { incomeOf, incomePeriod } from './income.js';
import { inflationPlaceOf, latestInflation, month } from './inflation.js';
import { ministry, places } from './ministry.js';
import { cityWage, decisionsOf, provinceWageIn, wageOf } from './wages.js';
import * as m from '../paraglide/messages.js';

const ORIGIN = 'https://biayahidup.datatins.com';
const RICE = 'beras-medium';

const inEach = (textOf) => Object.fromEntries(LOCALES.map((locale) => [locale, textOf(locale)]));

const provinceWageFigure = (province, { year, wage }) => [
  (locale) => m.door_province_wage({ province, year }, { locale }),
  wage,
  formatRupiah,
];

// As on the page of the city: a decision of the governor can be newer than the numbers of the ministry.
function cityWageFigure({ code, provinceCode, province }) {
  const { current } = decisionsOf(provinceCode);
  const own = current ? cityWage(code, current) : null;

  return own === null
    ? provinceWageFigure(province, provinceWageIn(provinceCode))
    : [(locale) => m.door_city_wage({ year: current.year }, { locale }), own, formatRupiah];
}

// As on the map of the wages, which has only the numbers of the ministry.
const mapWageFigure = (region) => provinceWageFigure(region.province, wageOf(region).history.at(-1));

// BPS measures some cities. The others get the number of their province, and so do the cities of Jakarta.
function inflationFigure(region) {
  const { code, provinceCode, province } = region;
  const isOwn = code === provinceCode || inflationPlaceOf(region)?.code === code;
  const until = (locale) => formatMonth(month, locale, 'short');

  return [
    (locale) =>
      isOwn
        ? m.door_inflation({ month: until(locale) }, { locale })
        : m.door_province_inflation({ province, month: until(locale) }, { locale }),
    latestInflation(isOwn ? code : provinceCode).yearly,
    formatPercent,
  ];
}

function riceFigure({ code }) {
  const { raw, filled } = ministry.foodSeries(RICE);
  const day = ministry.lastDate(raw.get(code));

  return [(locale) => m.door_rice({ date: formatDate(day, locale) }, { locale }), filled.get(code).at(-1), formatPrice];
}

const averageWageFigure = ({ code }) => [
  (locale) => m.income_wage_fact({ period: formatMonth(incomePeriod('wage'), locale, 'short') }, { locale }),
  incomeOf('wage', code),
  formatRupiah,
];

const poorFigure = ({ code }) => [
  (locale) => m.income_poor_fact({ period: incomePeriod('poor') }, { locale }),
  incomeOf('poor', code),
  formatPercent,
];

// Provinces have no page of their own here, so their link opens the map of the wages.
export const doorRegions = [
  ...provinces.map(({ code, name }) => ({
    code,
    provinceCode: code,
    province: name,
    href: `/upah/?provinsi=${code}`,
    figuresOf: [mapWageFigure, averageWageFigure, inflationFigure, poorFigure],
  })),
  ...places.map((region) => ({
    ...region,
    href: `/kota/${region.slug}/`,
    figuresOf: [cityWageFigure, riceFigure, inflationFigure, poorFigure],
  })),
];

export const doorJson = (region) => ({
  code: region.code,
  url: inEach((locale) => ORIGIN + localizeHref(region.href, locale)),
  figures: region.figuresOf
    .map((figureOf) => figureOf(region))
    .filter(([, value]) => value !== null)
    .map(([label, value, format]) => ({ label: inEach(label), value: inEach((locale) => format(value, locale)) })),
});
