<script setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import PlaceCombo from './PlaceCombo.vue';
import SegFilter from './SegFilter.vue';
import { changeTone, formatChange, formatDate, formatPrice, formatShort } from '../lib/format.js';
import { icon } from '../lib/icons.js';
import { changeColor, changeColors, changeLimits, priceColor, priceColors } from '../lib/map-colors.js';
import { PERIODS, priceSteps } from '../lib/prices.js';

const { foods, cities, average, labels } = defineProps({
  // The foods, with their group.
  foods: { type: Array, required: true },
  cities: { type: Array, required: true },
  // The price and the changes of each food in all cities together, for the first HTML: { food: { price, changes } }.
  average: { type: Object, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const DEFAULTS = { food: foods[0].id, city: '', period: 'month', colors: 'price' };
const food = ref(DEFAULTS.food);
const city = ref(DEFAULTS.city);
const period = ref(DEFAULTS.period);
// What the colours of the map show: the price or its change.
const colors = ref(DEFAULTS.colors);
const theme = ref('light');
const latest = shallowRef(null);
const hasFailed = ref(false);
const hovered = ref(null);
const noMap = ref(false);
const canvas = ref(null);
let map = null;

const cityByCode = new Map(cities.map((item) => [item.code, item]));
const groups = [...Map.groupBy(foods, ({ group }) => group)];
const periodOptions = Object.keys(PERIODS).map((value) => ({ value, label: labels.periods[value] }));
const colorOptions = ['price', 'change'].map((value) => ({ value, label: labels.colors[value] }));

const selectedFood = computed(() => foods.find(({ id }) => id === food.value));
const selectedCity = computed(() => cityByCode.get(city.value));
const cityPrices = computed(() => latest.value?.foods[food.value].cities ?? {});
const summaryOf = (id) =>
  city.value ? (latest.value?.foods[id].cities[city.value] ?? { price: null, changes: {} }) : average[id];
const limits = computed(() => priceSteps(Object.values(cityPrices.value).map(({ price }) => price)));

const dots = computed(() =>
  cities.flatMap(({ code, name, point }) => {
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
    cities.filter(({ code }) => cityPrices.value[code]),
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

async function loadLatest() {
  hasFailed.value = false;

  try {
    const response = await fetch('/api/latest.json');

    if (!response.ok) {
      throw new Error(`Latest prices: ${response.status}`);
    }

    latest.value = await response.json();
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
  }
}

const PARAMS = { food: 'pangan', city: 'kota', period: 'periode', colors: 'peta' };
const state = { food, city, period, colors };

function restoreUrl() {
  const params = new URLSearchParams(location.search);
  const allowed = {
    food: foods.map(({ id }) => id),
    city: cities.map(({ code }) => code),
    period: Object.keys(PERIODS),
    colors: ['price', 'change'],
  };

  for (const [key, name] of Object.entries(PARAMS)) {
    state[key].value = allowed[key].includes(params.get(name)) ? params.get(name) : DEFAULTS[key];
  }
}

function saveUrl() {
  const url = new URL(location.href);

  for (const [key, name] of Object.entries(PARAMS)) {
    if (state[key].value === DEFAULTS[key]) {
      url.searchParams.delete(name);
    } else {
      url.searchParams.set(name, state[key].value);
    }
  }

  history.replaceState(history.state, '', url);
}

const show = () => map?.show({ cities: dots.value, colors: provinceColors.value, selected: city.value });

function hoverMap(code, point) {
  const target = cityByCode.get(code);
  const summary = cityPrices.value[code];

  // The tip stays inside the map.
  const sides = point && { 'is-right': point.x < 250, 'is-above': point.y > canvas.value.clientHeight - 130 };

  hovered.value = target && summary ? { target, summary, sides, x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  city.value = code;
}

let darkMode = null;
const currentTheme = () => document.documentElement.dataset.theme ?? (darkMode.matches ? 'dark' : 'light');

function syncTheme() {
  if (theme.value !== currentTheme()) {
    theme.value = currentTheme();
    map?.setTheme(theme.value);
  }
}

watch([dots, provinceColors, city], show);
watch(city, () => {
  if (selectedCity.value) {
    map?.flyTo(selectedCity.value.point);
  }
});

onMounted(async () => {
  darkMode = matchMedia('(prefers-color-scheme: dark)');
  theme.value = currentTheme();
  darkMode.addEventListener('change', syncTheme);
  window.addEventListener('themechange', syncTheme);
  window.addEventListener('popstate', restoreUrl);
  restoreUrl();
  watch(Object.values(state), saveUrl);
  loadLatest();

  try {
    const [{ createMap }, { loadProvinces }] = await Promise.all([
      import('../lib/map-canvas.js'),
      import('../lib/borders.js'),
    ]);
    const firstTheme = theme.value;

    map = await createMap(canvas.value, {
      theme: firstTheme,
      labels,
      provinces: await loadProvinces(),
      onHover: hoverMap,
      onPick: pick,
    });
    show();

    if (theme.value !== firstTheme) {
      map.setTheme(theme.value);
    }
  } catch (error) {
    // Without WebGL there is no map, but the list works. Any other reason is a defect.
    if (error.name === 'GPUInitializationError') {
      console.warn(error);
    } else {
      reportError(error);
    }

    noMap.value = true;
  }
});
onUnmounted(() => {
  darkMode.removeEventListener('change', syncTheme);
  window.removeEventListener('themechange', syncTheme);
  window.removeEventListener('popstate', restoreUrl);
  map?.remove();
});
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
      </div>
      <div v-if="latest" class="map-legend">
        <p>{{ colors === 'price' ? labels.legendPrice : labels.legendChange[period] }}</p>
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
        <p class="lede">{{ labels.lede }}</p>
      </div>
      <PlaceCombo v-model="city" :cities="cities" :labels="labels" />
      <div class="period">
        <span class="muted">{{ labels.changeLabel }}</span>
        <SegFilter v-model="period" :options="periodOptions" :label="labels.changeLabel" />
      </div>
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="loadLatest">{{ labels.retry }}</button>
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
      <p class="muted small" v-html="labels.note"></p>
    </section>
  </div>
</template>

<style scoped>
.map-page {
  display: grid;
  grid-template-columns: 400px minmax(0, 1fr);
  height: calc(100svh - var(--header-h));
  border-bottom: 1px solid var(--rule);
}
.map-panel {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
  grid-column: 1;
  grid-row: 1;
  overflow-y: auto;
  padding: var(--s-5) var(--gutter);
  border-right: 1px solid var(--rule);
  background: var(--paper);
}
.map-panel > * {
  flex: none;
  margin: 0;
}
.map-panel .page-title {
  margin: 0 0 var(--s-2);
}
.map-panel .lede {
  margin: 0;
}
.map-view {
  position: relative;
  grid-column: 2;
  overflow: hidden;
  background: var(--panel);
}
.map-canvas {
  position: absolute;
  inset: 0;
}
.map-message {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  margin: 0;
  padding: var(--s-5);
  color: var(--muted);
}
.map-card,
.map-tip,
.map-legend {
  position: absolute;
  border: 1px solid var(--rule);
  border-radius: var(--r-2);
  background: var(--surface);
}
.map-card {
  top: var(--s-4);
  left: var(--s-4);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2) var(--s-4);
  max-width: calc(100% - 72px);
  padding: var(--s-3) var(--s-4);
  font-size: var(--fs-sm);
}
.map-tip {
  z-index: 2;
  display: grid;
  max-width: 240px;
  padding: var(--s-3) var(--s-4);
  box-shadow: var(--shadow-pop);
  font-size: var(--fs-xs);
  pointer-events: none;
  transform: translate(var(--tip-x, calc(-100% - 12px)), var(--tip-y, 12px));
}
.map-tip.is-right {
  --tip-x: 12px;
}
.map-tip.is-above {
  --tip-y: calc(-100% - 12px);
}
.map-tip strong {
  font-size: var(--fs-md);
}
.map-legend {
  bottom: var(--s-4);
  left: var(--s-4);
  padding: var(--s-3) var(--s-4);
  font-size: var(--fs-2xs);
}
.map-legend p {
  margin: 0 0 var(--s-2);
  color: var(--muted);
}
.map-legend ol {
  display: flex;
  margin: 0;
  padding: 0;
  list-style: none;
}
.map-legend li {
  display: grid;
  grid-template-rows: 10px 14px;
  gap: 2px;
  width: 42px;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
/* A number stands under the border between two colours. */
.map-legend li {
  text-indent: -50%;
}
.period {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-2) var(--s-3);
  font-size: var(--fs-xs);
}
.group-title {
  margin: 0 0 var(--s-2);
  font-size: var(--fs-sm);
}
.food-list {
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--rule);
  border-radius: 8px;
  background: var(--surface);
  list-style: none;
}
.food-list li {
  display: flex;
}
.food-list li + li {
  border-top: 1px solid var(--rule);
}
.food-list li:hover,
.food-list .is-selected {
  background: var(--accent-wash);
}
.food-list .is-selected {
  box-shadow: inset 3px 0 var(--accent);
}
.food-list button {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) auto 58px;
  gap: var(--s-3);
  align-items: baseline;
  min-height: 36px;
  padding: 7px 0 7px 12px;
  border: 0;
  background: none;
  color: var(--ink);
  font: inherit;
  font-size: var(--fs-sm);
  text-align: left;
  cursor: pointer;
}
.food-list a {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  color: var(--muted);
}
.food-list a:hover {
  color: var(--accent);
}
.food-price,
.change {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.food-price {
  font-weight: var(--fw-strong);
}
.map-view :deep(.maplibregl-ctrl-group) {
  border: 1px solid var(--rule);
  background: var(--surface);
  box-shadow: none;
}
.map-view :deep(.maplibregl-ctrl-group button + button) {
  border-color: var(--rule);
}
.map-view :deep(.maplibregl-ctrl-icon) {
  filter: var(--map-icon-filter);
}
.map-view :deep(.maplibregl-ctrl-attrib) {
  background: var(--surface);
  color: var(--muted);
  font-family: var(--sans);
  font-size: var(--fs-2xs);
}
.map-view :deep(.maplibregl-ctrl-attrib a) {
  color: inherit;
}
.map-view :deep(.maplibregl-ctrl-attrib-button) {
  background-color: transparent;
  filter: var(--map-icon-filter);
}
@media (max-width: 759px) {
  .map-page {
    display: flex;
    flex-direction: column;
    height: auto;
  }
  .map-view {
    height: 56svh;
    border-bottom: 1px solid var(--rule);
  }
  .map-panel {
    overflow: visible;
    border-right: 0;
  }
  .map-card {
    top: var(--s-3);
    left: var(--s-3);
  }
  /* The credits of the map are at the bottom, over the whole width and two lines. */
  .map-legend {
    bottom: 60px;
    left: var(--s-3);
  }
  .map-legend li {
    width: 38px;
  }
}
</style>
