<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { formatChange, formatIndex, formatPercent, formatRupiah, formatShare, formatShort } from '../lib/format.js';
import { numberColors, priceColors, UNKNOWN } from '../lib/map-colors.js';
import { priceSteps } from '../lib/prices.js';
import SegFilter from './SegFilter.vue';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { country, provinces, labels } = defineProps({
  // The country and each province: { code, name, foodShare, wageShare, cities }, and for each measure
  // { value, change, history }. A city: { code, name, slug, line, poor, unemployment, hdi, history }, with the history of the
  // last two.
  country: { type: Object, required: true },
  provinces: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const cities = provinces.flatMap((province) => province.cities.map((city) => ({ ...city, province })));
const rupiah = (value) => (value === null ? '–' : formatRupiah(value, locale));
const percent = (value) => formatPercent(value, locale);
const index = (value) => formatIndex(value, locale);
const percentTick = (value) => `${value.toLocaleString(locale)}%`;
const shortTick = (value) => formatShort(value, locale);
// BPS has the wages and the spending only by province.
const MEASURES = {
  upah: {
    key: 'wage',
    places: provinces,
    limits: priceSteps(provinces.map(({ wage }) => wage.value)),
    format: rupiah,
    tick: shortTick,
    note: ({ wageShare }) => (wageShare ? labels.wageShare.replace('{share}', formatShare(wageShare, locale)) : ''),
  },
  pengeluaran: {
    key: 'spending',
    places: provinces,
    limits: priceSteps(provinces.map(({ spending }) => spending.value)),
    format: rupiah,
    tick: shortTick,
    note: ({ foodShare }) => labels.foodShare.replace('{share}', formatShare(foodShare, locale)),
  },
  garis: {
    key: 'line',
    places: cities,
    limits: priceSteps(cities.map(({ line }) => line)),
    format: rupiah,
    tick: shortTick,
    note: ({ poor }) => `${labels.dated.poor}: ${percent(poor)}`,
  },
  miskin: {
    key: 'poor',
    places: cities,
    limits: [5, 7, 10, 15, 25],
    format: percent,
    tick: percentTick,
    note: ({ line }) => `${labels.dated.line}: ${rupiah(line)}`,
  },
  pengangguran: {
    key: 'unemployment',
    places: cities,
    limits: [2, 3, 4, 5, 7],
    format: percent,
    tick: percentTick,
    note: ({ hdi }) => `${labels.dated.hdi}: ${index(valueIn(hdi))}`,
  },
  ipm: {
    key: 'hdi',
    places: cities,
    limits: [65, 70, 73, 76, 80],
    format: index,
    tick: (value) => value.toLocaleString(locale),
    note: ({ unemployment }) => `${labels.dated.unemployment}: ${percent(valueIn(unemployment))}`,
  },
};
const measureId = ref('upah');
// The code of a province or of a city.
const place = ref('');
const borders = shallowRef({});
const hasFailed = ref(false);
const hovered = ref(null);
const canvas = ref(null);
const list = ref(null);

const { theme, noMap } = useMap({
  canvas,
  scene: computed(() => scene.value),
  labels,
  onHover: hoverMap,
  onPick: pick,
});
const measureOptions = Object.entries(MEASURES).map(([value, { key }]) => ({ value, label: labels.names[key] }));
const measure = computed(() => MEASURES[measureId.value]);
const byCity = computed(() => measure.value.places === cities);
const borderName = computed(() => (byCity.value ? 'regencies' : 'provinces'));
const provinceCode = computed(() => place.value.split('.')[0]);
// A province has { value, history } for each measure, and a city only the number.
const valueIn = (entry) => (entry?.value === undefined ? entry : entry.value);
const valueOf = (item) => valueIn(item[measure.value.key]);
const hasChange = computed(() => ['wage', 'spending', 'line'].includes(measure.value.key));
const rows = computed(() => [country, ...provinces.toSorted((a, b) => valueOf(b) - valueOf(a))]);
const scene = computed(() => ({
  hasDots: false,
  shapes: borders.value[borderName.value] ?? [],
  colors: numberColors(
    measure.value.places.map((item) => [item.code, valueOf(item)]),
    measure.value.limits,
    theme.value,
  ),
  cities: [],
  selected: byCity.value ? place.value : provinceCode.value,
}));
const legend = computed(() => {
  const { limits, tick } = measure.value;

  return priceColors(limits, theme.value).map((color, step) => ({
    color,
    text: step ? tick(limits[step - 1]) : '',
  }));
});
const hasNoData = computed(() => measure.value.places.some((item) => !Number.isFinite(valueOf(item))));
const highest = computed(() => Math.max(...rows.value.flatMap((item) => item[measure.value.key].history)));
// The shares of BPS and of the World Bank are under each other for the country.
const scaleOf = (item) => (item === country && measure.value.key === 'poor' ? 100 : highest.value);
// The newest first. `largerAt` is the first number of a larger area, or -1.
const periodsOf = (history, smallerFrom = 0) => {
  const periods = history
    .map((value, step) => ({ value, step, period: labels.periods[measure.value.key][step] }))
    .filter(({ value }) => value !== null)
    .toReversed();

  return { periods, largerAt: periods.findIndex(({ step }) => step < smallerFrom) };
};
const hasCityHistory = computed(() => ['unemployment', 'hdi'].includes(measure.value.key));
// The history of the province, after that of the chosen city when the measure has one.
const historiesOf = (item) => {
  const city = hasCityHistory.value && item.cities?.find(({ code }) => code === place.value);
  const key = measure.value.key;

  // A city can be higher than every province, and the bars of both have one scale.
  const scale = Math.max(scaleOf(item), ...(city ? city.history[key] : []));

  return [city, item].filter(Boolean).map((target) => ({
    code: target.code,
    title: city ? `${labels.names[key]}, ${target.name}` : labels.names[key],
    ...(target === city ? periodsOf(city.history[key]) : periodsOf(item[key].history, item[key].smallerFrom)),
    scale,
  }));
};
const factsOf = (item) =>
  Object.values(MEASURES).map(({ key, format, note }) => ({
    key,
    name: labels.facts[key],
    text: format(item[key].value),
    note: ['wage', 'spending'].includes(key) ? note(item) : '',
  }));
const citiesOf = (item) => item.cities.toSorted((a, b) => valueOf(b) - valueOf(a));
// The two numbers of a city that belong to the measure of the map.
const columns = computed(() =>
  (hasCityHistory.value ? ['pengangguran', 'ipm'] : ['garis', 'miskin']).map((id) => MEASURES[id]),
);

async function load() {
  const name = borderName.value;

  hasFailed.value = false;

  if (borders.value[name]) {
    return;
  }

  try {
    const { loadBorders } = await import('../lib/borders.js');
    const shapes = await loadBorders(name);

    borders.value = { ...borders.value, [name]: shapes };
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
  }
}

function hoverMap(code, point) {
  const target = measure.value.places.find((item) => item.code === code);

  hovered.value = target ? { target, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  place.value = code;
}

useUrlState({
  peta: { state: measureId, allowed: () => Object.keys(MEASURES), initial: () => 'upah' },
  wilayah: {
    state: place,
    allowed: () => [country, ...provinces, ...cities].map(({ code }) => code),
    initial: () => '',
  },
});
// The map of the provinces has no cities.
watch(byCity, () => {
  hovered.value = null;
  load();
});
// A place that the reader chose on the map can be far down in the list.
watch(place, async () => {
  await nextTick();
  // The row of a city is inside the one of its province.
  (list.value.querySelector('.is-city') ?? list.value.querySelector('.is-selected'))?.scrollIntoView({
    block: 'nearest',
  });
});
onMounted(load);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <div class="map-view">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div class="map-card">
        <SegFilter v-model="measureId" :options="measureOptions" :label="labels.colorsLabel" />
      </div>
      <div
        v-if="hovered"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span
          >{{ hovered.target.name
          }}<template v-if="hovered.target.province">, {{ hovered.target.province.name }}</template></span
        >
        <span>{{ labels.dated[measure.key] }}</span>
        <strong>{{ measure.format(valueOf(hovered.target)) }}</strong>
        <span>{{ measure.note(hovered.target) }}</span>
      </div>
      <div v-if="!noMap" class="map-legend">
        <p>{{ labels.legends[measure.key] }}</p>
        <ol>
          <li v-for="step in legend" :key="step.color">
            <span class="swatch" :style="{ background: step.color }"></span><span>{{ step.text }}</span>
          </li>
        </ol>
        <p v-if="hasNoData" class="no-data">
          <span class="swatch" :style="{ background: UNKNOWN[theme] }"></span>{{ labels.noData }}
        </p>
      </div>
    </div>
    <section class="map-panel" :aria-label="labels.title">
      <div>
        <h1 class="page-title">{{ labels.title }}</h1>
        <p class="lede">{{ labels.lede }}</p>
      </div>
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <p class="muted small">{{ labels.notes[measure.key] }}</p>
      <ul ref="list" class="food-list income-list">
        <li v-for="item in rows" :key="item.code" :class="{ 'is-selected': item.code === provinceCode }">
          <button
            type="button"
            :aria-expanded="item.code === provinceCode"
            @click="place = item.code === provinceCode ? '' : item.code"
          >
            <component :is="item === country ? 'strong' : 'span'">{{ item.name }}</component>
            <span class="food-price">{{ measure.format(valueOf(item)) }}</span>
            <span v-if="hasChange" class="change">{{ formatChange(item[measure.key].change, locale) }}</span>
          </button>
          <div v-if="item.code === provinceCode" class="income-details">
            <dl class="facts">
              <div v-for="fact in factsOf(item)" :key="fact.key">
                <dt>{{ fact.name }}</dt>
                <dd>
                  {{ fact.text }}
                  <span v-if="fact.note" class="muted">{{ fact.note }}</span>
                </dd>
              </div>
            </dl>
            <template v-if="byCity && item.cities">
              <h2 class="group-title">{{ labels.cities }}</h2>
              <table class="cities">
                <thead>
                  <tr>
                    <td></td>
                    <th v-for="column in columns" :key="column.key" scope="col">{{ labels.dated[column.key] }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="city in citiesOf(item)" :key="city.code" :class="{ 'is-city': city.code === place }">
                    <th scope="row">
                      <a :href="`${labels.cityHref}${city.slug}/`">{{ city.name }}</a>
                    </th>
                    <td v-for="column in columns" :key="column.key">{{ column.format(city[column.key]) }}</td>
                  </tr>
                </tbody>
              </table>
            </template>
            <template v-for="history in historiesOf(item)" :key="history.code">
              <h2 class="group-title">{{ labels.history }}: {{ history.title }}</h2>
              <ol class="years">
                <template v-for="({ period, value }, position) in history.periods" :key="period">
                  <li v-if="position === history.largerAt" class="larger-area">{{ labels.largerArea }}</li>
                  <li>
                    <span>{{ period }}</span>
                    <span class="bar" aria-hidden="true"
                      ><span :style="{ width: `${(value / history.scale) * 100}%` }"></span
                    ></span>
                    <span>{{ measure.format(value) }}</span>
                  </li>
                </template>
              </ol>
            </template>
            <p v-if="labels.newProvinceNotes[measure.key]?.[item.code]" class="muted small">
              {{ labels.newProvinceNotes[measure.key][item.code] }}
            </p>
            <template v-if="item === country && measure.key === 'poor'">
              <h2 class="group-title world-bank">{{ labels.worldBank.title }}</h2>
              <ol class="years">
                <li v-for="{ year, share } in labels.worldBank.years" :key="year">
                  <span>{{ year }}</span>
                  <span class="bar" aria-hidden="true"><span :style="{ width: `${share}%` }"></span></span>
                  <span>{{ percent(share) }}</span>
                </li>
              </ol>
            </template>
          </div>
        </li>
      </ul>
      <p class="muted small" v-html="labels.source"></p>
    </section>
  </div>
</template>

<style scoped>
/* Six choices are wider than the map, so they have three rows. On a phone they scroll, as in the other lists. */
@media (min-width: 760px) {
  .map-card :deep(.seg) {
    display: grid;
    grid-template-columns: repeat(2, auto);
  }
  .map-card :deep(.seg button:nth-child(n + 3)) {
    border-top: 1px solid var(--rule);
  }
  .map-card :deep(.seg button:nth-child(odd)) {
    border-left: 0;
  }
}
.income-list > li {
  flex-wrap: wrap;
}
/* A percentage or an index has no change beside it. */
.income-list button:not(:has(.change)) {
  grid-template-columns: minmax(0, 1fr) auto;
}
/* On a phone, the header and the menu cover the ends of the screen. */
@media (max-width: 759px) {
  .income-list > li,
  .is-city {
    scroll-margin: calc(var(--header-h) + var(--s-2)) 0 80px;
  }
}
.income-details {
  flex: 0 0 100%;
  padding: var(--s-2) 12px var(--s-4);
  font-size: var(--fs-sm);
}
.facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--s-3) var(--s-4);
  margin: 0 0 var(--s-4);
}
.facts dt {
  color: var(--muted);
  font-size: var(--fs-xs);
}
.facts dd {
  margin: 0;
  font-weight: var(--fw-strong);
}
.facts dd span {
  display: block;
  font-size: var(--fs-xs);
  font-weight: var(--fw-body);
}
.cities {
  width: 100%;
  margin-bottom: var(--s-4);
  border-collapse: collapse;
}
.cities :is(th, td) {
  padding: 3px 0 3px var(--s-2);
  font-weight: inherit;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.cities thead th {
  color: var(--muted);
  font-size: var(--fs-xs);
  font-variant-numeric: normal;
}
.cities th[scope='row'] {
  padding-left: 0;
  font-variant-numeric: normal;
  text-align: left;
}
.cities .is-city {
  font-weight: var(--fw-strong);
}
.world-bank {
  margin-top: var(--s-4);
}
/* The links of the other lists are icons. */
.cities a {
  display: inline;
  width: auto;
  margin: 0;
  color: var(--accent);
}
.years + .group-title {
  margin-top: var(--s-4);
}
.years {
  margin: 0;
  padding: 0;
  list-style: none;
}
.years li {
  display: grid;
  border: 0;
  grid-template-columns: 62px minmax(0, 1fr) 88px;
  align-items: center;
  gap: var(--s-3);
  padding: 2px 0;
  font-variant-numeric: tabular-nums;
}
.years li > :last-child {
  text-align: right;
}
.years .larger-area {
  display: block;
  margin-top: var(--s-2);
  color: var(--muted);
  font-size: var(--fs-xs);
  font-variant-numeric: normal;
}
.years .larger-area + li {
  border-top: 1px solid var(--rule-strong);
}
.map-legend .no-data {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  margin: var(--s-2) 0 0;
}
.map-legend .no-data .swatch {
  width: 18px;
  height: 10px;
}
.bar > span {
  display: block;
  height: 8px;
  border-radius: 0 var(--r-1) var(--r-1) 0;
  background: var(--accent);
}
</style>
