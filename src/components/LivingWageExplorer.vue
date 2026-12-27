<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue';
import { formatNumber, formatRupiah, formatShort } from '../lib/format.js';
import { FAMILY_ADULTS, FOOD_SHARE, gramsOf, livingWage } from '../lib/living-wage-steps.js';
import { priceColor, priceColors } from '../lib/map-colors.js';
import { priceSteps } from '../lib/prices.js';
import PlaceCombo from './PlaceCombo.vue';
import { tipSides, useMap } from '../lib/use-map.js';
import { useUrlState } from '../lib/use-url-state.js';
import '../styles/explorer.css';

const { country, cities, foods, labels } = defineProps({
  // Indonesia and each city: { code, name, prices, own, total }, with a price for each food, and whether it is of the city
  // itself. A city also has { slug, province, others: [{ name, wage, note }] }, with the official numbers.
  country: { type: Object, required: true },
  cities: { type: Array, required: true },
  foods: { type: Array, required: true },
  labels: { type: Object, required: true },
});

const { locale } = labels;
const city = ref('');
const borders = shallowRef([]);
const hasFailed = ref(false);
const hovered = ref(null);
const canvas = ref(null);
const limits = priceSteps(cities.map(({ total }) => total));

const { theme, noMap } = useMap({
  canvas,
  scene: computed(() => scene.value),
  labels,
  onHover: hoverMap,
  onPick: pick,
});
const rupiah = (value) => formatRupiah(value, locale);
const scene = computed(() => ({
  hasDots: false,
  shapes: borders.value,
  colors: Object.fromEntries(cities.map(({ code, total }) => [code, priceColor(total, limits, theme.value)])),
  cities: [],
  selected: city.value,
}));
const legend = computed(() =>
  priceColors(limits, theme.value).map((color, index) => ({
    color,
    text: index ? formatShort(limits[index - 1], locale) : '',
  })),
);
const place = computed(() => cities.find(({ code }) => code === city.value) ?? country);
const steps = computed(() => livingWage(foods, place.value.prices));
const compared = computed(() => {
  const rows = [{ name: labels.ours, wage: place.value.total, isOurs: true }, ...place.value.others, labels.union];
  const highest = Math.max(...rows.map(({ wage }) => wage));

  return rows.map((row) => ({ ...row, width: `${(row.wage / highest) * 100}%` }));
});
const grams = foods.map((food) => formatNumber(Math.round(gramsOf(food)), locale));

async function load() {
  hasFailed.value = false;

  try {
    const { loadBorders } = await import('../lib/borders.js');

    borders.value = await loadBorders('regencies');
  } catch (error) {
    console.warn(error);
    hasFailed.value = true;
  }
}

function hoverMap(code, point) {
  const target = cities.find((item) => item.code === code);

  hovered.value = target ? { target, sides: tipSides(point, canvas.value), x: point.x, y: point.y } : null;
}

function pick(code) {
  hovered.value = null;
  city.value = code;
}

useUrlState({
  kota: { state: city, allowed: () => cities.map(({ code }) => code), initial: () => '' },
});
onMounted(load);
</script>

<template>
  <div class="map-page" :style="{ '--map-icon-filter': theme === 'dark' ? 'invert(1)' : 'none' }">
    <section class="map-view" :aria-label="labels.mapLabel">
      <div ref="canvas" class="map-canvas"></div>
      <p v-if="noMap" class="map-message">{{ labels.noMap }}</p>
      <div
        v-if="hovered"
        :class="['map-tip', hovered.sides]"
        :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }"
      >
        <span>{{ hovered.target.name }}, {{ hovered.target.province }}</span>
        <strong>{{ rupiah(hovered.target.total) }}</strong>
        <span>{{ labels.perFamily }}</span>
      </div>
      <div class="map-legend">
        <p>{{ labels.legend }}</p>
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
      <p v-if="hasFailed" role="alert">
        {{ labels.failed }} <button class="btn" type="button" @click="load">{{ labels.retry }}</button>
      </p>
      <div role="status">
        <p class="answer">
          {{ labels.need.replace('{place}', place.name) }} <strong>{{ rupiah(place.total) }}</strong>
          {{ labels.perMonth }}
        </p>
        <p>{{ labels.twoEarners.replace('{wage}', rupiah(place.total / 2)) }}</p>
      </div>
      <div>
        <h2 class="group-title">{{ labels.compare }}</h2>
        <ul class="compared">
          <li v-for="row in compared" :key="row.name" :class="{ 'is-ours': row.isOurs }">
            <span>{{ row.name }}</span>
            <b>{{ rupiah(row.wage) }}</b>
            <span class="bar" aria-hidden="true"><span :style="{ width: row.width }"></span></span>
            <small v-if="row.note" class="muted">{{ row.note }}</small>
          </li>
        </ul>
        <p class="muted small">{{ labels.compareNote }}</p>
      </div>
      <div>
        <h2 class="group-title">{{ labels.steps }}</h2>
        <ol class="steps">
          <li>
            {{ labels.stepFood }}
            <table>
              <thead>
                <tr>
                  <th scope="col">{{ labels.food }}</th>
                  <th scope="col">{{ labels.grams }}</th>
                  <th scope="col">{{ labels.price }}</th>
                  <th scope="col">{{ labels.cost }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(food, index) in foods" :key="food.id">
                  <th scope="row">{{ food.name }}</th>
                  <td>{{ grams[index] }}</td>
                  <td>{{ rupiah(place.prices[index]) }}{{ place.own[index] ? '' : '*' }}</td>
                  <td>{{ rupiah(steps.costs[index]) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colspan="3">{{ labels.total }}</th>
                  <td>{{ rupiah(steps.day) }}</td>
                </tr>
              </tfoot>
            </table>
            <p class="muted small">{{ labels.gramsNote }}</p>
            <p v-if="place.own.includes(false)" class="muted small">* {{ labels.notOwn }}</p>
          </li>
          <li>
            {{ labels.stepFamily }}
            <span class="sum"
              >{{ rupiah(steps.day) }} × {{ FAMILY_ADULTS }} × 365 ÷ 12 = <b>{{ rupiah(steps.food) }}</b></span
            >
          </li>
          <li>
            {{ labels.stepShare }}
            <span class="sum"
              >{{ rupiah(steps.food) }} ÷ {{ formatNumber(FOOD_SHARE, locale) }} ≈
              <b>{{ rupiah(place.total) }}</b></span
            >
          </li>
        </ol>
      </div>
      <p v-if="place.slug">
        <a class="btn" :href="`${labels.cityHref}${place.slug}/`">{{
          labels.openCity.replace('{name}', place.name)
        }}</a>
      </p>
      <p class="muted small" v-html="labels.note"></p>
    </section>
  </div>
</template>

<style scoped>
.answer strong {
  display: block;
  font-size: var(--fs-xl);
}
.map-panel p {
  margin: 0 0 var(--s-2);
}
.compared,
.steps {
  margin: 0 0 var(--s-2);
  padding: 0;
  list-style: none;
  font-size: var(--fs-sm);
}
.compared li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px var(--s-3);
  margin-bottom: var(--s-2);
}
.compared b {
  font-weight: var(--fw-body);
  font-variant-numeric: tabular-nums;
}
.compared .is-ours > :not(.bar) {
  font-weight: var(--fw-strong);
}
.bar,
.compared small {
  grid-column: 1 / -1;
}
.bar > span {
  display: block;
  height: 8px;
  border-radius: 0 3px 3px 0;
  background: var(--muted);
}
.is-ours .bar > span {
  background: var(--accent);
}
.steps {
  counter-reset: step;
}
.steps > li {
  margin-bottom: var(--s-4);
  counter-increment: step;
}
.steps > li::before {
  content: counter(step) '. ';
  font-weight: var(--fw-strong);
}
.sum {
  display: block;
  margin-top: var(--s-1);
  font-variant-numeric: tabular-nums;
}
.steps table {
  width: 100%;
  margin: var(--s-2) 0;
  border-collapse: collapse;
}
.steps :is(th, td) {
  padding: 3px 0 3px var(--s-2);
  font-weight: inherit;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.steps thead th {
  color: var(--muted);
  font-size: var(--fs-xs);
}
.steps :is(th[scope='row'], th:first-child) {
  padding-left: 0;
  text-align: left;
}
.steps tfoot :is(th, td) {
  border-top: 1px solid var(--rule);
  font-weight: var(--fw-strong);
}
</style>
