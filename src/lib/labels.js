import { foodName, foods, GROUPS } from './data.js';
import * as m from '../paraglide/messages.js';

const groupLabels = () => ({
  rice: m.group_rice(),
  meat: m.group_meat(),
  onion: m.group_onion(),
  chili: m.group_chili(),
  oil: m.group_oil(),
});

const loadLabels = () => ({ loading: m.loading(), failed: m.load_failed(), retry: m.retry() });

export const explorerLabels = () => ({
  ...loadLabels(),
  groups: groupLabels(),
  surveyLabel: m.survey_label(),
  surveys: { bi: m.survey_bank(), kemendag: m.survey_ministry() },
  place: m.place_label(),
  allCities: m.all_cities(),
  searchPlace: m.search_place(),
  clearPlace: m.clear_place(),
  noMatches: m.no_matches(),
  changeLabel: m.change_label(),
  periods: { day: m.period_day(), week: m.period_week(), month: m.period_month(), year: m.period_year() },
  since: { day: m.since_day(), week: m.since_week(), month: m.since_month(), year: m.since_year() },
  colorsLabel: m.colors_label(),
  colors: { price: m.colors_price(), change: m.colors_change() },
  legendPrice: { kg: m.legend_price(), lt: m.legend_price_liter() },
  sameSince: m.same_since({ date: '{date}' }),
  legendChange: { day: m.legend_day(), week: m.legend_week(), month: m.legend_month(), year: m.legend_year() },
  mapLabel: m.map_label(),
  noMap: m.map_unavailable(),
  attribution: m.map_attribution(),
  zoomIn: m.map_zoom_in(),
  zoomOut: m.map_zoom_out(),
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
