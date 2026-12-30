import { rent, transport, unusualFees, waterYear } from './city-prices.js';
import { foodName, foods, GROUPS } from './data.js';
import {
  formatDate,
  formatList,
  formatMonth,
  formatNumber,
  formatPercent,
  formatRupiah,
  formatShare,
} from './format.js';
import { fuelDate, fuelSeen, isFuelOld } from './fuel.js';
import { isLpgOld, lpgDate, lpgSeen } from './lpg.js';
import {
  incomeCountry,
  incomePeriod,
  incomePeriods,
  incomeProvinces,
  minimumYear,
  smallerFrom,
  UNEMPLOYMENT_MONTH,
  WORLD_BANK_LINE,
  worldBankShares,
} from './income.js';
import { minimumWageOf } from './wages.js';
import * as m from '../paraglide/messages.js';

export function decisionName({ number, isMinistry, isNews, paper }, province) {
  if (paper) {
    return m.paper_news_name({ paper });
  }

  if (isNews) {
    return m.government_news_name({ province });
  }

  return isMinistry ? m.regulation_name({ number }) : m.decision_name({ province, number });
}

const seenText = ({ date, seen, isOld }, locale) =>
  isOld
    ? m.fuel_old_date({ date: formatDate(date, locale), seen: formatDate(seen, locale) })
    : formatDate(date, locale);

export const fuelDateText = (locale) => seenText({ date: fuelDate, seen: fuelSeen, isOld: isFuelOld }, locale);
export const lpgDateText = (locale) => seenText({ date: lpgDate, seen: lpgSeen, isOld: isLpgOld }, locale);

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

export const wageLabels = (year, costYear, locale) => ({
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
  average: m.income_wage_average({
    month: formatMonth(incomePeriod('wage'), locale),
    wage: '{wage}',
    share: '{share}',
    year: minimumYear,
  }),
  cost: m.khl_province({ costYear, cost: '{cost}', year: costYear + 1, share: '{share}' }),
});

export const livingWageLabels = () => ({
  ...loadLabels(),
  ...placeLabels(),
  ...mapLabels(),
  place: m.living_place(),
  allCities: m.living_country(),
  mapLabel: m.living_map_label(),
  perFamily: m.living_per_family(),
  perMonth: m.wage_month(),
  need: m.living_need({ place: '{place}' }),
  twoEarners: m.living_two({ wage: '{wage}' }),
  compare: m.living_compare(),
  ours: m.living_ours(),
  compareNote: m.living_compare_note(),
  steps: m.living_steps(),
  stepFood: m.living_step_food(),
  food: m.living_food(),
  grams: m.living_grams(),
  price: m.living_price(),
  cost: m.living_cost(),
  total: m.living_total(),
  notOwn: m.living_not_own(),
  gramsNote: m.living_grams_note(),
  stepFamily: m.living_step_family(),
  stepShare: m.living_step_share(),
  openCity: m.open_cost({ name: '{name}' }),
});

const cityPriceLabels = () => ({
  ...loadLabels(),
  ...placeLabels(),
  ...mapLabels(),
  place: m.living_place(),
  allCities: m.living_country(),
  unit: m.wage_month(),
  unknown: m.cost_unknown(),
  openCity: m.open_cost({ name: '{name}' }),
});

export const rentLabels = () => ({
  ...cityPriceLabels(),
  title: m.rent_title(),
  names: { kontrak: m.rent_contract_name({ year: rent.year }), sewa: m.rent_monthly_name({ year: rent.year }) },
  mapLabel: m.rent_map_label(),
  kindLabel: m.rent_kind(),
  kinds: { kontrak: m.rent_contract(), sewa: m.rent_monthly() },
  kindNotes: { kontrak: m.rent_contract_note(), sewa: m.rent_monthly_note() },
  warning: m.rent_size(),
  middle: m.rent_middle(),
  highest: m.rent_highest(),
  lowest: m.rent_lowest(),
});

export const schoolNames = () => ({
  tk: m.school_tk(),
  sd: m.school_sd(),
  smp: m.school_smp(),
  sma: m.school_sma(),
  kuliah: m.school_college(),
});

export const schoolLabels = () => ({
  ...cityPriceLabels(),
  title: m.school_title(),
  names: schoolNames(),
  mapLabel: m.school_map_label(),
  kindLabel: m.school_kind(),
  kinds: {
    tk: m.school_tk(),
    sd: m.school_sd_short(),
    smp: m.school_smp_short(),
    sma: m.school_sma_short(),
    kuliah: m.school_college_short(),
  },
  warning: m.school_warning(),
  middle: m.cost_middle(),
});

// About the fees that are far from those of other cities. Undefined without one.
export function unusualFeesText(fees, locale) {
  const names = unusualFees(fees).map((kind) => schoolNames()[kind]);

  return names.length ? m.school_unusual({ names: formatList(names, locale) }) : undefined;
}

export const transportLabels = () => ({
  ...cityPriceLabels(),
  title: m.fare_title(),
  names: { angkutan: m.fare_name({ year: transport.year }) },
  mapLabel: m.fare_map_label(),
  unit: m.fare_unit(),
  warning: m.fare_warning(),
  middle: m.cost_middle(),
});

export const waterLabels = () => ({
  ...cityPriceLabels(),
  title: m.water_title(),
  names: { air: m.water_name({ year: waterYear }) },
  mapLabel: m.water_map_label(),
  unit: m.water_unit(),
  warning: m.water_warning({ year: waterYear }),
  middle: m.cost_middle(),
});

export function versusLabels() {
  const names = { first: '{first}', second: '{second}', share: '{share}' };

  return {
    ...placeLabels(),
    first: m.versus_first(),
    second: m.versus_second(),
    sentences: {
      food: {
        more: m.versus_food_more(names),
        less: m.versus_food_less(names),
        same: m.versus_food_same(names),
        unsure: m.versus_food_unsure(),
      },
      minimum: { more: m.versus_wage_more(names), less: m.versus_wage_less(names), same: m.versus_wage_same() },
    },
    choose: m.versus_choose(),
    number: m.versus_number(),
    difference: m.versus_difference(),
    allJakarta: m.versus_jakarta(),
    unusual: m.versus_unusual(),
    openCity: m.open_cost({ name: '{name}' }),
  };
}

// The minimum wage that counts in a city or regency, for a list with other numbers.
export function minimumWageRow(region) {
  const { year, wage, isOwn, isSure } = minimumWageOf(region);

  return {
    name: isOwn ? m.living_city_minimum({ year }) : m.living_province_minimum({ year }),
    wage,
    note: isSure ? null : m.living_unknown_minimum(),
  };
}

// The month of the survey that has the unemployed of one year, such as "August 2025".
export const unemploymentMonth = (year, locale, style) => formatMonth(`${year}-${UNEMPLOYMENT_MONTH}`, locale, style);

// About each new province of Papua, which has no numbers from before it was one.
export function newProvinceNotes(measure) {
  const note = m.income_papua_since({ year: incomePeriods(measure)[smallerFrom(measure, '91')] });

  return Object.fromEntries(['93', '94', '95', '96'].map((code) => [code, note]));
}

// The name of each measure with its period, such as "Poverty line per person, 2026".
export const incomeFacts = (locale) => ({
  wage: m.income_wage_fact({ period: formatMonth(incomePeriod('wage'), locale) }),
  spending: m.income_spending_fact({ period: incomePeriod('spending') }),
  line: m.income_line_fact({ period: incomePeriod('line') }),
  poor: m.income_poor_fact({ period: incomePeriod('poor') }),
  unemployment: m.income_unemployment_fact({ period: unemploymentMonth(incomePeriod('unemployment'), locale) }),
  hdi: m.income_hdi_fact({ period: incomePeriod('hdi') }),
  worldBank: m.world_bank_fact({ period: worldBankShares.at(-1).year }),
});

// How the World Bank counts the same people.
const worldBankText = (locale) =>
  m.world_bank_note({
    share: formatPercent(worldBankShares.at(-1).share, locale),
    year: worldBankShares.at(-1).year,
    line: formatRupiah(WORLD_BANK_LINE.rupiah, locale),
    lineYear: WORLD_BANK_LINE.year,
  });

export function incomeLabels(locale) {
  const facts = incomeFacts(locale);

  return {
    ...loadLabels(),
    ...mapLabels(),
    mapLabel: m.income_map_label(),
    colorsLabel: m.colors_label(),
    names: {
      wage: m.income_wage(),
      spending: m.income_spending(),
      line: m.income_line(),
      poor: m.income_poor(),
      unemployment: m.income_unemployment(),
      hdi: m.income_hdi(),
    },
    facts,
    // The name of each measure with the period of its number, short enough for a tooltip and the head of a column.
    dated: {
      wage: `${m.income_wage()}, ${formatMonth(incomePeriod('wage'), locale, 'short')}`,
      spending: `${m.income_spending()} ${incomePeriod('spending')}`,
      line: `${m.income_line()} ${incomePeriod('line')}`,
      poor: `${m.income_poor()} ${incomePeriod('poor')}`,
      unemployment: `${m.income_unemployment()}, ${unemploymentMonth(incomePeriod('unemployment'), locale, 'short')}`,
      hdi: `${m.income_hdi()} ${incomePeriod('hdi')}`,
    },
    noData: m.fuel_no_data(),
    largerArea: m.income_larger_area(),
    legends: {
      wage: m.income_legend({ name: facts.wage }),
      spending: m.income_legend({ name: facts.spending }),
      line: m.income_legend({ name: facts.line }),
      poor: facts.poor,
      unemployment: m.income_unemployment_legend({ name: facts.unemployment }),
      hdi: m.income_hdi_legend({ name: facts.hdi }),
    },
    notes: {
      wage: m.income_wage_note({
        count: incomeProvinces.filter(({ wageShare }) => wageShare !== null && wageShare < 1).length,
        total: incomeProvinces.filter(({ wageShare }) => wageShare !== null).length,
        year: minimumYear,
      }),
      spending: m.income_spending_note({ share: formatShare(incomeCountry.foodShare, locale) }),
      line: `${m.income_line_note()} ${worldBankText(locale)}`,
      poor: `${m.income_poor_note()} ${worldBankText(locale)}`,
      unemployment: m.income_unemployment_note({ definition: m.unemployment_definition() }),
      hdi: m.income_hdi_note(),
    },
    periods: {
      wage: incomePeriods('wage').map((period) => formatMonth(period, locale, 'short')),
      spending: incomePeriods('spending'),
      line: incomePeriods('line'),
      poor: incomePeriods('poor'),
      unemployment: incomePeriods('unemployment').map((year) => unemploymentMonth(year, locale, 'short')),
      hdi: incomePeriods('hdi'),
    },
    newProvinceNotes: { unemployment: newProvinceNotes('unemployment'), hdi: newProvinceNotes('hdi') },
    wageShare: m.income_wage_share({ share: '{share}', year: minimumYear }),
    foodShare: m.income_food_share({ share: '{share}' }),
    cities: m.income_cities(),
    history: m.wage_history(),
    worldBank: { title: m.world_bank_history(), years: worldBankShares.toReversed() },
  };
}

export const fuelLabels = () => ({
  ...loadLabels(),
  ...mapLabels(),
  mapLabel: m.fuel_map_label(),
  picker: { search: m.search_place(), noMatches: m.no_matches() },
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
  picker: { search: m.search(), noMatches: m.no_matches_short(), clear: m.no_city() },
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

export function salaryLabels() {
  const names = { difference: '{difference}', family: '{family}', place: '{place}', need: '{need}' };

  return {
    ...placeLabels(),
    salary: m.salary_amount(),
    adults: m.salary_adults_label(),
    children: m.salary_children_label(),
    adultTexts: [1, 2, 3, 4].map((count) => [
      String(count),
      count === 1 ? m.salary_adult() : m.salary_adults({ count }),
    ]),
    childTexts: [0, 1, 2, 3, 4, 5].map((count) => [
      String(count),
      [m.salary_no_children(), m.salary_child()][count] ?? m.salary_children({ count }),
    ]),
    answers: {
      more: m.salary_enough(names),
      less: m.salary_short(names),
      same: m.salary_same(names),
    },
    empty: m.salary_empty(),
    yours: m.salary_yours(),
    need: m.salary_need(),
    compareNote: m.salary_compare_note(),
    first: m.salary_first(),
    amount: m.salary_rupiah(),
    share: m.salary_share(),
    food: m.salary_food(),
    afterFood: m.salary_after_food(),
    rent: m.rent_contract_name({ year: rent.year }),
    afterRent: m.salary_after_rent(),
    noRent: m.salary_no_rent(),
    notEnough: m.salary_not_enough(),
    unknown: m.cost_unknown(),
    oneJakarta: m.inflation_jakarta(),
    others: m.salary_others({ place: '{place}' }),
    allJakarta: m.versus_jakarta(),
    openCity: m.open_cost({ name: '{name}' }),
  };
}
