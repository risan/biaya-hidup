import { foodName, foods, GROUPS } from './data.js';
import { formatDate, formatNumber } from './format.js';
import { fuelDate, fuelSeen, isFuelOld } from './fuel.js';
import * as m from '../paraglide/messages.js';

export function decisionName({ number, isMinistry, isNews }, province) {
  if (isNews) {
    return m.government_news_name({ province });
  }

  return isMinistry ? m.regulation_name({ number }) : m.decision_name({ province, number });
}

export function fuelDateText(locale) {
  const date = formatDate(fuelDate, locale);

  return isFuelOld ? m.fuel_old_date({ date, seen: formatDate(fuelSeen, locale) }) : date;
}

const groupLabels = () => ({
  rice: m.group_rice(),
  meat: m.group_meat(),
  onion: m.group_onion(),
  chili: m.group_chili(),
  oil: m.group_oil(),
});

const loadLabels = () => ({ loading: m.loading(), failed: m.load_failed(), retry: m.retry() });

const placeLabels = () => ({
  place: m.place_label(),
  allCities: m.all_cities(),
  searchPlace: m.search_place(),
  clearPlace: m.clear_place(),
  noMatches: m.no_matches(),
});

const mapLabels = () => ({
  noMap: m.map_unavailable(),
  attribution: m.map_attribution(),
  zoomIn: m.map_zoom_in(),
  zoomOut: m.map_zoom_out(),
});

export const pickerLabels = () => ({ ...placeLabels(), place: m.picker_label(), allCities: m.picker_none() });

export const inflationLabels = () => ({
  ...loadLabels(),
  ...placeLabels(),
  ...mapLabels(),
  place: m.inflation_place(),
  allCities: m.whole_country(),
  allGroups: m.all_groups(),
  groupsTitle: m.groups_title(),
  mapLabel: m.inflation_map_label(),
  legend: m.inflation_legend(),
  inYear: m.since_year(),
  inMonth: m.inflation_in_month(),
  openCity: m.open_cost({ name: '{name}' }),
  noteProvinces: m.inflation_note_provinces(),
  noteGroup: m.inflation_note_group(),
});

export const wageLabels = (year, costYear) => ({
  ...loadLabels(),
  ...mapLabels(),
  mapLabel: m.wage_map_label(),
  legend: m.wage_legend({ year }),
  sinceYear: m.wage_since({ year: year - 1 }),
  buys: m.wage_buys(),
  history: m.wage_history(),
  cities: m.city_wages_title(),
  colorsLabel: m.colors_label(),
  colors: { ump: m.wage_colors_ump(), khl: m.wage_colors_khl() },
  legendCost: m.khl_legend({ year: costYear + 1, costYear }),
  ofCost: m.khl_of({ year: costYear }),
  cost: m.khl_province({ costYear, cost: '{cost}', year: costYear + 1, share: '{share}' }),
});

export const fuelLabels = () => ({
  ...loadLabels(),
  ...mapLabels(),
  mapLabel: m.fuel_map_label(),
  legend: m.fuel_legend(),
  region: m.fuel_region(),
  notSold: m.fuel_not_sold(),
  byRegion: m.fuel_by_region({ name: '{name}' }),
  history: m.fuel_history({ name: '{name}', region: '{region}' }),
  now: m.fuel_now(),
  noData: m.fuel_no_data(),
});

export function powerName({ va, upTo, hasSubsidy, isOpen }, locale) {
  const power = [va, upTo]
    .filter(Boolean)
    .map((value) => formatNumber(value, locale))
    .join('–');

  if (hasSubsidy) {
    return m.electricity_power_subsidy({ power });
  }

  return isOpen ? m.electricity_power_open({ power }) : `${power} VA`;
}

export const electricityLabels = () => ({
  power: m.electricity_power(),
  use: m.electricity_use(),
  bill: m.electricity_bill(),
  billNote: m.electricity_bill_note(),
  lowest: m.electricity_bill_lowest({ bill: '{bill}' }),
});

export const calculatorLabels = () => ({
  amount: m.calculator_amount(),
  since: m.calculator_since(),
  now: m.calculator_now(),
  worth: m.calculator_worth({ amount: '{amount}', worth: '{worth}', year: '{year}' }),
});

// The two numbers of the inflation chart, in the place of the foods.
export const inflationMeasures = () => [
  { id: 'yearly', name: m.measure_yearly() },
  { id: 'monthly', name: m.measure_monthly() },
];

export const explorerLabels = () => ({
  ...loadLabels(),
  ...placeLabels(),
  ...mapLabels(),
  groups: groupLabels(),
  surveyLabel: m.survey_label(),
  surveys: { bi: m.survey_bank(), kemendag: m.survey_ministry() },
  changeLabel: m.change_label(),
  periods: { day: m.period_day(), week: m.period_week(), month: m.period_month(), year: m.period_year() },
  since: { day: m.since_day(), week: m.since_week(), month: m.since_month(), year: m.since_year() },
  colorsLabel: m.colors_label(),
  colors: { price: m.colors_price(), change: m.colors_change() },
  legendPrice: { kg: m.legend_price(), lt: m.legend_price_liter() },
  sameSince: m.same_since({ date: '{date}' }),
  legendChange: { day: m.legend_day(), week: m.legend_week(), month: m.legend_month(), year: m.legend_year() },
  mapLabel: m.map_label(),
  openFood: m.open_food({ name: '{name}' }),
  openCity: m.open_city({ name: '{name}' }),
});

export const chartLabels = (locale) => ({
  ...loadLabels(),
  locale,
  chartLabel: m.chart_label(),
  rangeLabel: m.range_label(),
  ranges: { '3m': m.range_3m(), '1y': m.range_1y(), '5y': m.range_5y(), all: m.range_all() },
  compareWith: m.compare_with(),
  noCity: m.no_city(),
  average: m.average_line(),
  food: m.food_label(),
});

export const inflationChartLabels = (locale) => ({
  ...chartLabels(locale),
  chartLabel: m.inflation_chart_label(),
  ranges: { '5y': m.range_5y(), '20y': m.range_20y(), all: m.range_all() },
  average: m.whole_country(),
  food: m.measure_label(),
});

// Without a unit, a price is for 1 kg.
export const foodOptions = (locale, list = foods) =>
  GROUPS.flatMap((group) =>
    list
      .filter((food) => food.group === group)
      .map(({ id, unit, bankFood, ...names }) => ({ id, name: foodName(names, locale), group, unit, bankFood })),
  );

// By province, from west to east, as in the region codes.
export const cityOptions = (regions) =>
  regions.map(({ code, slug, name, province, point }) => ({ code, slug, name, province, point }));
