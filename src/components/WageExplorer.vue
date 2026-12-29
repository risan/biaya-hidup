<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import { formatChange, formatRupiah, formatShare, formatShort } from '../lib/format.js';
import { priceColor, priceColors } from '../lib/map-colors.js';
import { priceSteps } from '../lib/prices.js';
import SegFilter from './SegFilter.vue';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { provinces, labels } = defineProps({
  // From the highest wage to the lowest: { code, name, wage, change, history, cost, costShare, average, averageShare, buys: [{ name, amount }],
  // cities }, where cities is null, or { years, places: [{ name, href, wages }], notes }, with a text for each year, and links in the notes.
  provinces: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const province = ref('');
// What the map shows: the wage, or how much of the cost of a decent life it is.
const colors = ref('ump');
const borders = shallowRef([]);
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
const colorOptions = Object.entries(labels.colors).map(([value, label]) => ({ value, label }));
const MEASURES = {
  ump: {
    limits: priceSteps(provinces.map(({ wage }) => wage)),
    valueOf: ({ wage }) => wage,
    format: (limit) => formatShort(limit, locale),
  },
  khl: {
    limits: [0.6, 0.7, 0.8, 0.9, 1],
    valueOf: ({ costShare }) => costShare,
    format: (limit) => formatShare(limit, locale),
  },
};
const measure = computed(() => MEASURES[colors.value]);
const rows = computed(() => provinces.toSorted((a, b) => measure.value.valueOf(b) - measure.value.valueOf(a)));
const scene = computed(() => ({
  hasDots: false,
  shapes: borders.value,
  colors: Object.fromEntries(
    provinces.map((item) => [item.code, priceColor(measure.value.valueOf(item), measure.value.limits, theme.value)]),
  ),
  cities: [],
  selected: province.value,
}));
const legend = computed(() =>
  priceColors(measure.value.limits, theme.value).map((color, index) => ({
    color,
    text: index ? measure.value.format(measure.value.limits[index - 1]) : '',
  })),
);
const highest = Math.max(...provinces.flatMap(({ history }) => history.map(({ wage }) => wage)));

async function load() {
  hasFailed.value = false;

  try {
    const { loadBorders } = await import('../lib/borders.js');

    borders.value = await loadBorders('provinces');
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
  }
}

const costText = ({ cost, costShare }) =>
  labels.cost.replace('{cost}', formatRupiah(cost, locale)).replace('{share}', formatShare(costShare, locale));

const averageText = ({ average, averageShare }) =>
  labels.average.replace('{wage}', formatRupiah(average, locale)).replace('{share}', formatShare(averageShare, locale));

function hoverMap(code, point) {
  const target = provinces.find((item) => item.code === code);

  hovered.value = target ? { target, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  province.value = code;
}

useUrlState({
  peta: { state: colors, allowed: () => Object.keys(MEASURES), initial: () => 'ump' },
  provinsi: { state: province, allowed: () => provinces.map(({ code }) => code), initial: () => '' },
});
// A province that the reader chose on the map can be far down in the list.
watch(province, async () => {
  await nextTick();
  list.value.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
});
onMounted(load);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <div class="map-view">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div class="map-card">
        <SegFilter v-model="colors" :options="colorOptions" :label="labels.colorsLabel" />
      </div>
      <div
        v-if="hovered"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span>{{ hovered.target.name }}</span>
        <template v-if="colors === 'khl'">
          <strong>{{ formatShare(hovered.target.costShare, locale) }} {{ labels.ofCost }}</strong>
          <span>KHL {{ formatRupiah(hovered.target.cost, locale) }}</span>
        </template>
        <template v-else>
          <strong>{{ formatRupiah(hovered.target.wage, locale) }}</strong>
          <span>{{ formatChange(hovered.target.change, locale) }} {{ labels.sinceYear }}</span>
        </template>
      </div>
      <div v-if="!noMap" class="map-legend">
        <p>{{ colors === 'khl' ? labels.legendCost : labels.legend }}</p>
        <ol>
          <li v-for="step in legend" :key="step.color">
            <span class="swatch" :style="{ background: step.color }"></span><span>{{ step.text }}</span>
          </li>
        </ol>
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
      <p class="muted small">{{ colors === 'khl' ? labels.costNote : labels.higher }}</p>
      <ul ref="list" class="food-list wage-list">
        <li v-for="item in rows" :key="item.code" :class="{ 'is-selected': item.code === province }">
          <button
            type="button"
            :aria-expanded="item.code === province"
            @click="province = item.code === province ? '' : item.code"
          >
            <span>{{ item.name }}</span>
            <template v-if="colors === 'khl'">
              <span>{{ formatRupiah(item.cost, locale) }}</span>
              <strong class="change">{{ formatShare(item.costShare, locale) }}</strong>
            </template>
            <template v-else>
              <span class="food-price">{{ formatRupiah(item.wage, locale) }}</span>
              <span class="change">{{ formatChange(item.change, locale) }}</span>
            </template>
          </button>
          <div v-if="item.code === province" class="wage-details">
            <p class="cost">{{ costText(item) }}</p>
            <p v-if="item.averageShare" class="cost">{{ averageText(item) }}</p>
            <h2 class="group-title">{{ labels.buys }}</h2>
            <dl class="buys">
              <div v-for="food in item.buys" :key="food.id">
                <dt>{{ food.name }}</dt>
                <dd>{{ food.amount ?? '–' }} {{ food.unit }}</dd>
              </div>
            </dl>
            <h2 class="group-title">{{ labels.history }}</h2>
            <ol class="years">
              <li v-for="{ year, wage } in item.history.toReversed()" :key="year">
                <span>{{ year }}</span>
                <span class="bar" aria-hidden="true"
                  ><span :style="{ width: `${(wage / highest) * 100}%` }"></span
                ></span>
                <span>{{ formatRupiah(wage, locale) }}</span>
              </li>
            </ol>
            <template v-if="item.cities">
              <h2 class="group-title">{{ labels.cities }}</h2>
              <table v-if="item.cities.places.length" class="city-wages">
                <thead>
                  <tr>
                    <td></td>
                    <th v-for="year in item.cities.years" :key="year" scope="col">{{ year }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="city in item.cities.places" :key="city.href">
                    <th scope="row">
                      <a :href="city.href">{{ city.name }}</a>
                    </th>
                    <td v-for="(wage, index) in city.wages" :key="index">
                      {{ wage }}
                    </td>
                  </tr>
                </tbody>
              </table>
              <p v-for="note in item.cities.notes" :key="note" class="muted small" v-html="note"></p>
            </template>
          </div>
        </li>
      </ul>
      <p class="muted small" v-html="labels.note"></p>
    </section>
  </div>
</template>

<style scoped>
.wage-list > li {
  flex-wrap: wrap;
}
/* On a phone, the header and the menu cover the ends of the screen. */
@media (max-width: 759px) {
  .wage-list > li {
    scroll-margin: calc(var(--header-h) + var(--s-2)) 0 80px;
  }
}
.wage-details {
  flex: 0 0 100%;
  padding: var(--s-2) 12px var(--s-4);
  font-size: var(--fs-sm);
}
.cost {
  margin: 0 0 var(--s-4);
}
.buys {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--s-2) var(--s-4);
  margin: 0 0 var(--s-4);
}
.buys dt {
  color: var(--muted);
  font-size: var(--fs-xs);
}
.buys dd {
  margin: 0;
  font-weight: var(--fw-strong);
}
.city-wages {
  width: 100%;
  border-collapse: collapse;
}
.city-wages :is(th, td) {
  padding: 3px 0 3px var(--s-2);
  font-weight: inherit;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.city-wages thead th {
  color: var(--muted);
  font-size: var(--fs-xs);
}
.city-wages th[scope='row'] {
  padding-left: 0;
  font-variant-numeric: normal;
  text-align: left;
}
/* The links of the other lists are icons. */
.city-wages a {
  display: inline;
  width: auto;
  margin: 0;
  color: var(--accent);
}
.years {
  margin: 0 0 var(--s-4);
  padding: 0;
  list-style: none;
}
.years li {
  display: grid;
  border: 0;
  grid-template-columns: 36px minmax(0, 1fr) 88px;
  align-items: center;
  gap: var(--s-3);
  padding: 2px 0;
  font-variant-numeric: tabular-nums;
}
.years li > :last-child {
  text-align: right;
}
.bar > span {
  display: block;
  height: 8px;
  border-radius: 0 var(--r-1) var(--r-1) 0;
  background: var(--accent);
}
</style>
