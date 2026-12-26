<script setup>
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import PlaceCombo from './PlaceCombo.vue';
import SegFilter from './SegFilter.vue';
import { changeTone, formatChange, formatDate, formatPrice, formatShort } from '../lib/format.js';
import { icon } from '../lib/icons.js';
import { changeColor, changeColors, changeLimits, priceColor, priceColors } from '../lib/map-colors.js';
import { PERIODS, priceSteps } from '../lib/prices.js';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { surveys, cities, labels } = defineProps({
  // By name. `foods` has the foods with their group, `codes` the cities, and `average` the price and the changes of each
  // food in all cities together, for the first HTML: { food: { price, changes } }. A survey of almost every city and
  // regency colours their shapes, and a smaller one has a dot for each city.
  surveys: { type: Object, required: true },
  cities: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const DEFAULTS = { survey: Object.keys(surveys)[0], city: '', period: 'month', colors: 'price' };
const survey = ref(DEFAULTS.survey);
const foods = computed(() => surveys[survey.value].foods);
const food = ref(foods.value[0].id);
const city = ref(DEFAULTS.city);
const period = ref(DEFAULTS.period);
// What the colours of the map show: the price or its change.
const colors = ref(DEFAULTS.colors);
// The newest prices of each survey, and the borders, as they arrive.
const files = shallowRef({});
const borders = shallowRef({});
const latest = computed(() => files.value[survey.value]);
const hasFailed = ref(false);
const hovered = ref(null);
const canvas = ref(null);

const { theme, noMap, flyTo } = useMap({
  canvas,
  scene: computed(() => scene.value),
  labels,
  onHover: hoverMap,
  onPick: pick,
});
const cityByCode = new Map(cities.map((item) => [item.code, item]));
const surveyCities = computed(() => surveys[survey.value].codes.map((code) => cityByCode.get(code)));
const groups = computed(() => [...Map.groupBy(foods.value, ({ group }) => group)]);
const surveyOptions = Object.keys(surveys).map((value) => ({ value, label: labels.surveys[value] }));
const periodOptions = Object.keys(PERIODS).map((value) => ({ value, label: labels.periods[value] }));
const colorOptions = ['price', 'change'].map((value) => ({ value, label: labels.colors[value] }));

const selectedFood = computed(() => foods.value.find(({ id }) => id === food.value));
const selectedCity = computed(() => cityByCode.get(city.value));
const cityPrices = computed(() => latest.value?.foods[food.value].cities ?? {});
const summaryOf = (id) =>
  city.value
    ? (latest.value?.foods[id].cities[city.value] ?? { price: null, changes: {} })
    : surveys[survey.value].average[id];
const limits = computed(() => priceSteps(Object.values(cityPrices.value).map(({ price }) => price)));

const dots = computed(() =>
  surveyCities.value.flatMap(({ code, name, point }) => {
    const summary = cityPrices.value[code];
    const change = summary?.changes[period.value];

    if (!summary || (colors.value === 'change' && change === null)) {
      return [];
    }

    const color =
      colors.value === 'price'
        ? priceColor(summary.price, limits.value, theme.value)
        : changeColor(change, period.value, theme.value);
    const value = colors.value === 'price' ? formatPrice(summary.price, locale) : formatChange(change, locale);

    return [{ code, point, color, text: `${name}\n${value}` }];
  }),
);

// A province has the colour of the average of its cities.
const provinceColors = computed(() => {
  const byProvince = Map.groupBy(
    surveyCities.value.filter(({ code }) => cityPrices.value[code]),
    ({ code }) => code.slice(0, 2),
  );

  return Object.fromEntries(
    [...byProvince].flatMap(([province, members]) => {
      const known = members
        .map(({ code }) => cityPrices.value[code])
        .filter(({ changes }) => colors.value === 'price' || changes[period.value] !== null);
      const mean = (valueOf) => known.reduce((total, summary) => total + valueOf(summary), 0) / known.length;

      if (!known.length) {
        return [];
      }

      const price = mean((summary) => summary.price);

      if (colors.value === 'price') {
        return [[province, priceColor(price, limits.value, theme.value)]];
      }

      const before = mean((summary) => summary.price / (1 + summary.changes[period.value]));

      return [[province, changeColor(price / before - 1, period.value, theme.value)]];
    }),
  );
});

const scene = computed(() => {
  const { hasDots } = surveys[survey.value];

  return {
    hasDots,
    shapes: borders.value[shapesOf(survey.value)] ?? [],
    colors: hasDots ? provinceColors.value : Object.fromEntries(dots.value.map(({ code, color }) => [code, color])),
    cities: dots.value,
    selected: city.value,
  };
});

const legend = computed(() => {
  if (colors.value === 'price') {
    return priceColors(limits.value, theme.value).map((color, index) => ({
      color,
      text: index ? formatShort(limits.value[index - 1], locale) : '',
    }));
  }

  const steps = changeLimits(period.value);
  const texts = [...steps.toReversed().map((limit) => -limit), ...steps];

  return changeColors(theme.value).map((color, index) => ({
    color,
    text: index ? formatChange(texts[index - 1], locale).replace(/[.,]0(?=\D*$)/, '') : '',
  }));
});

async function loadPrices(name) {
  if (!files.value[name]) {
    const response = await fetch(surveys[name].file);

    if (!response.ok) {
      throw new Error(`Latest prices: ${response.status}`);
    }

    const file = await response.json();

    files.value = { ...files.value, [name]: file };
  }
}

async function loadShapes(name) {
  if (!borders.value[name]) {
    const { loadBorders } = await import('../lib/borders.js');
    const shapes = await loadBorders(name);

    borders.value = { ...borders.value, [name]: shapes };
  }
}

const shapesOf = (name) => (surveys[name].hasDots ? 'provinces' : 'regencies');

async function load() {
  const name = survey.value;

  hasFailed.value = false;

  try {
    await Promise.all([loadPrices(name), loadShapes(shapesOf(name))]);
  } catch (error) {
    console.warn(error);

    // The reader can have chosen the other survey in the meantime.
    if (name === survey.value) {
      hasFailed.value = true;
    }
  }
}

useUrlState({
  // The survey comes first, because the foods and the cities depend on it.
  survei: { state: survey, allowed: () => Object.keys(surveys), initial: () => DEFAULTS.survey },
  pangan: { state: food, allowed: () => foods.value.map(({ id }) => id), initial: () => foods.value[0].id },
  kota: { state: city, allowed: () => surveys[survey.value].codes, initial: () => DEFAULTS.city },
  periode: { state: period, allowed: () => Object.keys(PERIODS), initial: () => DEFAULTS.period },
  peta: { state: colors, allowed: () => ['price', 'change'], initial: () => DEFAULTS.colors },
});

// The two surveys have other names for the same food. Without the same one, the first of its kind is the nearest.
function chooseSurvey(name) {
  const { bankFood, id, group } = selectedFood.value;

  survey.value = name;

  food.value = (
    foods.value.find((item) => item.id === bankFood || item.bankFood === id) ??
    foods.value.find((item) => item.id === id) ??
    foods.value.find((item) => item.group === group)
  ).id;
  city.value = surveys[name].codes.includes(city.value) ? city.value : '';
}

function hoverMap(code, point) {
  const target = cityByCode.get(code);
  const summary = cityPrices.value[code];

  hovered.value =
    target && summary ? { target, summary, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  city.value = code;
}

watch(survey, () => {
  hovered.value = null;
  load();
});
watch(city, () => {
  if (selectedCity.value) {
    flyTo(selectedCity.value.point);
  }
});
onMounted(load);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <section class="map-view" :aria-label="labels.mapLabel">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div class="map-card">
        <strong>{{ selectedFood.name }}</strong>
        <SegFilter v-model="colors" :options="colorOptions" :label="labels.colorsLabel" />
      </div>
      <div
        v-if="hovered"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span>{{ hovered.target.name }}, {{ hovered.target.province }}</span>
        <strong>{{ formatPrice(hovered.summary.price, locale) }}</strong>
        <span
          ><b :class="['change', changeTone(hovered.summary.changes[period])]">{{
            formatChange(hovered.summary.changes[period], locale)
          }}</b>
          {{ labels.since[period] }}</span
        >
        <span class="muted">{{ formatDate(hovered.summary.date, locale) }}</span>
        <span v-if="!surveys[survey].hasDots" class="muted">{{
          labels.sameSince.replace('{date}', formatDate(hovered.summary.same_since, locale))
        }}</span>
      </div>
      <div v-if="latest" class="map-legend">
        <p>{{ colors === 'price' ? labels.legendPrice[selectedFood.unit ?? 'kg'] : labels.legendChange[period] }}</p>
        <ol>
          <li v-for="step in legend" :key="step.color">
            <span class="swatch" :style="{ background: step.color }"></span>{{ step.text }}
          </li>
        </ol>
      </div>
    </section>
    <section class="map-panel" :aria-label="labels.title">
      <div>
        <h1 class="page-title">{{ labels.title }}</h1>
        <p class="lede">{{ surveys[survey].lede }}</p>
      </div>
      <div class="period">
        <span class="muted">{{ labels.surveyLabel }}</span>
        <SegFilter
          :model-value="survey"
          :options="surveyOptions"
          :label="labels.surveyLabel"
          @update:model-value="chooseSurvey"
        />
      </div>
      <PlaceCombo v-model="city" :cities="surveyCities" :labels="labels" />
      <div class="period">
        <span class="muted">{{ labels.changeLabel }}</span>
        <SegFilter v-model="period" :options="periodOptions" :label="labels.changeLabel" />
      </div>
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <div v-for="[group, members] in groups" :key="group">
        <h2 class="group-title">{{ labels.groups[group] }}</h2>
        <ul class="food-list">
          <li v-for="item in members" :key="item.id" :class="{ 'is-selected': item.id === food }">
            <button type="button" :aria-pressed="item.id === food" @click="food = item.id">
              <span class="food-name">{{ item.name }}</span>
              <span class="food-price">{{ formatPrice(summaryOf(item.id).price, locale) }}</span>
              <span :class="['change', changeTone(summaryOf(item.id).changes[period])]">{{
                formatChange(summaryOf(item.id).changes[period], locale)
              }}</span>
            </button>
            <a
              v-if="surveys[survey].hasFoodPages"
              :href="`${labels.foodHref}${item.id}/`"
              :aria-label="labels.openFood.replace('{name}', item.name)"
              :title="labels.openFood.replace('{name}', item.name)"
              v-html="icon('chart-line', { size: 15 })"
            ></a>
          </li>
        </ul>
      </div>
      <p v-if="selectedCity">
        <a class="btn" :href="`${labels.cityHref}${selectedCity.slug}/`">{{
          labels.openCity.replace('{name}', selectedCity.name)
        }}</a>
      </p>
      <p class="muted small" v-html="surveys[survey].note"></p>
    </section>
  </div>
</template>
